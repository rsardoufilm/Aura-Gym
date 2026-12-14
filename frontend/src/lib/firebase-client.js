// Firebase web client. The native Capacitor apps deliberately keep their existing
// paired-server authentication; this module is only active in the browser build.
import { initializeApp, getApps } from 'firebase/app'
import {
  getAuth, onAuthStateChanged, setPersistence, browserLocalPersistence,
  GoogleAuthProvider, signInWithPopup, signInWithRedirect, getRedirectResult,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, signOut,
} from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { MOBILE } from './mobile.js'
import { DEMO } from './demo.js'

const env = import.meta.env || {}
export const FIREBASE_WEB_PLATFORM = !MOBILE && !DEMO
const required = [
  'VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET', 'VITE_FIREBASE_MESSAGING_SENDER_ID', 'VITE_FIREBASE_APP_ID',
]
const missing = required.filter(key => !env[key])
export const FIREBASE_WEB_CONFIGURED = FIREBASE_WEB_PLATFORM && missing.length === 0
export const FIREBASE_MISSING_CONFIG = missing

let app = null
let auth = null
let db = null
let authReady = Promise.resolve(null)

if (FIREBASE_WEB_CONFIGURED) {
  try {
    const config = {
      apiKey: env.VITE_FIREBASE_API_KEY,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
      appId: env.VITE_FIREBASE_APP_ID,
    }
    app = getApps().length ? getApps()[0] : initializeApp(config)
    auth = getAuth(app)
    db = getFirestore(app)
    authReady = (async () => {
      await setPersistence(auth, browserLocalPersistence)
      // Complete a pending Google redirect before the store asks who is signed in.
      try { await getRedirectResult(auth) } catch (error) {
        console.warn('[Aura Gym] Não foi possível concluir o retorno do Google:', error?.code || error)
      }
      return await new Promise(resolve => {
        const unsubscribe = onAuthStateChanged(auth, user => {
          unsubscribe()
          resolve(user || null)
        }, error => {
          unsubscribe()
          console.error('[Aura Gym] Falha ao restaurar a sessão Firebase:', error)
          resolve(null)
        })
      })
    })()
  } catch (error) {
    console.error('[Aura Gym] Firebase não pôde ser inicializado:', error)
    app = auth = db = null
    authReady = Promise.resolve(null)
  }
}

export { app, auth, db }
export const FIREBASE_WEB_READY = FIREBASE_WEB_CONFIGURED && !!auth && !!db

export function firebaseUser(user) {
  if (!user) return null
  return {
    id: user.uid,
    uid: user.uid,
    name: user.displayName || user.email?.split('@')[0] || 'Usuário Aura Gym',
    email: user.email || '',
    photoURL: user.photoURL || null,
    provider: user.providerData?.[0]?.providerId || 'password',
    admin: false,
  }
}

export async function currentFirebaseUser() {
  if (!auth) return null
  const restored = await authReady.catch(() => null)
  // auth.currentUser is refreshed by the first onAuthStateChanged callback above.
  return firebaseUser(auth.currentUser || restored)
}

export function firebaseError(error) {
  const messages = {
    'auth/invalid-email': 'Confira o endereço de e-mail.',
    'auth/user-disabled': 'Esta conta foi desativada.',
    'auth/user-not-found': 'Não encontramos uma conta com esse e-mail.',
    'auth/wrong-password': 'A senha não confere.',
    'auth/invalid-credential': 'E-mail ou senha incorretos.',
    'auth/email-already-in-use': 'Este e-mail já está cadastrado. Entre na sua conta.',
    'auth/weak-password': 'Escolha uma senha com pelo menos 6 caracteres.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde um pouco e tente novamente.',
    'auth/network-request-failed': 'Sem conexão. Confira sua internet e tente novamente.',
    'auth/popup-closed-by-user': 'A janela de login foi fechada antes da conclusão.',
    'auth/popup-blocked': 'O navegador bloqueou a janela de login. Tente novamente.',
    'auth/unauthorized-domain': 'Este domínio não está autorizado no Firebase Authentication.',
    'auth/operation-not-allowed': 'Este método de login ainda não está ativado no Firebase.',
  }
  return messages[error?.code] || 'Não foi possível entrar agora. Tente novamente.'
}

function requireFirebase() {
  if (!auth || !db) {
    const error = new Error('Firebase não configurado para este site.')
    error.code = 'firebase-not-configured'
    throw error
  }
}

export async function firebaseGoogleSignIn() {
  requireFirebase()
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  // Mobile browsers behave more reliably with a full-page redirect than a popup.
  const mobileBrowser = /Android|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent || '')
  if (mobileBrowser) {
    await signInWithRedirect(auth, provider)
    return null
  }
  try {
    const result = await signInWithPopup(auth, provider)
    return firebaseUser(result.user)
  } catch (error) {
    // Popup blockers and restricted environments fall back to a full-page redirect.
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(error?.code)) {
      await signInWithRedirect(auth, provider)
      return null
    }
    throw error
  }
}

export async function firebaseEmailSignIn(email, password) {
  requireFirebase()
  const result = await signInWithEmailAndPassword(auth, email.trim(), password)
  return firebaseUser(result.user)
}

export async function firebaseEmailRegister(email, password) {
  requireFirebase()
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password)
  const displayName = email.trim().split('@')[0] || 'Usuário Aura Gym'
  try { await updateProfile(result.user, { displayName }) } catch (error) {
    console.warn('[Aura Gym] A conta foi criada, mas o nome de perfil não pôde ser salvo:', error)
  }
  return firebaseUser(result.user)
}

export async function firebaseSignOut() {
  if (!auth) {
    const error = new Error('Firebase Authentication não está disponível neste site.')
    error.code = 'firebase-not-configured'
    throw error
  }
  await signOut(auth)
}
