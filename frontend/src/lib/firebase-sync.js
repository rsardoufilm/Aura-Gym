// Cloud Firestore adapter for the web app's existing revision-based state sync.
// State is split into bounded documents under users/{uid}/state; the root user document
// stores only metadata. The mobile apps continue using their existing paired-server flow.
import {
  doc, runTransaction, serverTimestamp,
} from 'firebase/firestore'
import { db, currentFirebaseUser } from './firebase-client.js'

const CHUNK_CHARS = 150_000
const MAX_CHUNKS = 200
// Keep the full transaction below Firestore's 10 MiB request limit, including document overhead.
const MAX_STATE_BYTES = 8 * 1024 * 1024
const partId = index => 'part_' + String(index).padStart(3, '0')
const stateRef = (uid, index) => doc(db, 'users', uid, 'state', partId(index))

function splitState(state) {
  const json = JSON.stringify(state)
  const bytes = new TextEncoder().encode(json).byteLength
  if (bytes > MAX_STATE_BYTES) {
    const error = new Error('Seus dados passaram do limite seguro de 8 MB para uma única sincronização. Exporte um backup antes de continuar.')
    error.code = 'firebase-state-too-large'
    throw error
  }
  const chunks = []
  for (let i = 0; i < json.length; i += CHUNK_CHARS) chunks.push(json.slice(i, i + CHUNK_CHARS))
  if (chunks.length > MAX_CHUNKS) {
    const error = new Error('Seus dados ocupam mais espaço do que a sincronização aceita neste momento. Exporte um backup antes de continuar.')
    error.code = 'firebase-state-too-large'
    throw error
  }
  return chunks
}

function joinState(parts) {
  if (!parts.length) return null
  try { return JSON.parse(parts.map(part => part?.payload || '').join('')) }
  catch (cause) {
    const error = new Error('Os dados sincronizados estão incompletos. A cópia local foi preservada.')
    error.code = 'firebase-corrupt-state'
    error.cause = cause
    throw error
  }
}

async function readInsideTransaction(tx, uid, root) {
  const meta = root.exists() ? root.data() : {}
  const count = Math.max(0, Math.min(MAX_CHUNKS, Number(meta.chunkCount) || 0))
  const refs = Array.from({ length: count }, (_, i) => stateRef(uid, i))
  const snapshots = []
  // Firestore requires every transaction read to happen before its first write.
  for (const ref of refs) snapshots.push(await tx.get(ref))
  return {
    meta,
    state: joinState(snapshots.filter(s => s.exists()).sort((a, b) => a.id.localeCompare(b.id)).map(s => s.data())),
  }
}

// Ensure the user's profile document exists even before their first workout or setting change.
export async function ensureFirebaseProfile() {
  const user = await currentFirebaseUser()
  if (!user || !db) {
    const error = new Error('Entre na sua conta para sincronizar.')
    error.status = 401
    error.code = 'unauthenticated'
    throw error
  }
  const rootRef = doc(db, 'users', user.uid)
  return runTransaction(db, async tx => {
    const snapshot = await tx.get(rootRef)
    const existing = snapshot.exists() ? snapshot.data() : {}
    tx.set(rootRef, {
      uid: user.uid,
      email: user.email || '',
      displayName: user.name || '',
      photoURL: user.photoURL || '',
      revision: Number(existing.revision) || 0,
      chunkCount: Number(existing.chunkCount) || 0,
      wid: existing.wid || null,
      createdAt: existing.createdAt || serverTimestamp(),
      updatedAt: serverTimestamp(),
    }, { merge: true })
    return { uid: user.uid, revision: Number(existing.revision) || 0 }
  })
}

export async function readFirebaseState() {
  const user = await currentFirebaseUser()
  if (!user || !db) {
    const error = new Error('Entre na sua conta para sincronizar.')
    error.status = 401
    error.code = 'unauthenticated'
    throw error
  }
  return runTransaction(db, async tx => {
    const root = doc(db, 'users', user.uid)
    const snapshot = await tx.get(root)
    const { meta, state } = await readInsideTransaction(tx, user.uid, snapshot)
    return { state, rev: Number(meta.revision) || 0, wid: meta.wid || null }
  })
}

export async function writeFirebaseState({ state, baseRev, baseWid, stamped = true }) {
  const user = await currentFirebaseUser()
  if (!user || !db) {
    const error = new Error('Entre na sua conta para sincronizar.')
    error.status = 401
    error.code = 'unauthenticated'
    throw error
  }
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    const error = new Error('O conteúdo enviado para sincronização é inválido.')
    error.code = 'invalid-state'
    throw error
  }
  const chunks = splitState(state)
  const rootRef = doc(db, 'users', user.uid)
  const wid = String(state._wid || baseWid || 'web-' + user.uid.slice(0, 12))
  return runTransaction(db, async tx => {
    const root = await tx.get(rootRef)
    const { meta, state: latestState } = await readInsideTransaction(tx, user.uid, root)
    const revision = Number(meta.revision) || 0
    // A criação inicial também é protegida: sem revisão-base, só aceitamos gravar se o perfil
    // ainda estiver vazio. Isso impede que dois primeiros logins se sobrescrevam.
    if ((baseRev == null && revision > 0) || (baseRev != null && Number(baseRev) !== revision)) {
      const error = new Error('Outro dispositivo sincronizou alterações antes deste aparelho.')
      error.status = 409
      error.code = 'revision-conflict'
      error.data = { state: latestState, rev: revision, wid: meta.wid || null }
      throw error
    }

    const nextRevision = revision + 1
    const oldCount = Math.max(0, Math.min(MAX_CHUNKS, Number(meta.chunkCount) || 0))
    chunks.forEach((payload, index) => {
      tx.set(stateRef(user.uid, index), { payload, index, updatedAt: serverTimestamp() })
    })
    for (let index = chunks.length; index < oldCount; index++) tx.delete(stateRef(user.uid, index))
    tx.set(rootRef, {
      uid: user.uid,
      email: user.email || '',
      displayName: user.displayName || '',
      photoURL: user.photoURL || '',
      revision: nextRevision,
      chunkCount: chunks.length,
      wid,
      stamped: !!stamped,
      updatedAt: serverTimestamp(),
    }, { merge: true })
    return { ok: true, rev: nextRevision, wid }
  })
}
