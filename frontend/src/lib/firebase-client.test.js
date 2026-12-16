// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const user = {
    uid: 'firebase-user-1',
    displayName: 'Pessoa Teste',
    email: 'pessoa@example.com',
    photoURL: null,
    providerData: [{ providerId: 'google.com' }],
  }
  const auth = { currentUser: null }
  return {
    auth, user, native: false, observer: null, redirectResult: null, finishRedirect: null, finishObserver: null,
    popup: vi.fn(), redirect: vi.fn(), nativeGoogle: vi.fn(),
    signInCredential: vi.fn(), emailSignIn: vi.fn(), emailRegister: vi.fn(),
    setPersistence: vi.fn(async () => {}), getRedirectResult: vi.fn(async () => null),
    onAuthStateChanged: vi.fn((_auth, next) => {
      mocks.observer = next
      queueMicrotask(() => next(mocks.auth.currentUser))
      return () => {}
    }),
  }
})

vi.mock('firebase/app', () => ({
  initializeApp: vi.fn(() => ({})), getApps: vi.fn(() => []),
}))
vi.mock('firebase/auth', () => ({
  getAuth: vi.fn(() => mocks.auth),
  initializeAuth: vi.fn(() => mocks.auth),
  indexedDBLocalPersistence: {},
  browserLocalPersistence: {},
  onAuthStateChanged: mocks.onAuthStateChanged,
  setPersistence: mocks.setPersistence,
  GoogleAuthProvider: class {
    static credential = vi.fn(token => ({ providerId: 'google.com', idToken: token }))
    setCustomParameters = vi.fn()
  },
  signInWithCredential: mocks.signInCredential,
  signInWithPopup: mocks.popup,
  signInWithRedirect: mocks.redirect,
  getRedirectResult: mocks.getRedirectResult,
  signInWithEmailAndPassword: mocks.emailSignIn,
  createUserWithEmailAndPassword: mocks.emailRegister,
  updateProfile: vi.fn(async () => {}),
  signOut: vi.fn(async () => {}),
}))
vi.mock('firebase/firestore', () => ({ getFirestore: vi.fn(() => ({})) }))
vi.mock('@capacitor/core', () => ({ Capacitor: { isNativePlatform: () => mocks.native, Plugins: undefined } }))
vi.mock('@capacitor-firebase/authentication', () => ({
  FirebaseAuthentication: { signInWithGoogle: mocks.nativeGoogle },
}))
vi.mock('./demo.js', () => ({ DEMO: false }))

const env = {
  VITE_FIREBASE_API_KEY: 'test-api-key',
  VITE_FIREBASE_AUTH_DOMAIN: 'aura-gym-bc8c5.firebaseapp.com',
  VITE_FIREBASE_PROJECT_ID: 'aura-gym-bc8c5',
  VITE_FIREBASE_STORAGE_BUCKET: 'aura-gym-bc8c5.firebasestorage.app',
  VITE_FIREBASE_MESSAGING_SENDER_ID: '477057494407',
  VITE_FIREBASE_APP_ID: '1:477057494407:web:test',
}

async function loadClient(native = false, { deferRedirect = false, deferObserver = false } = {}) {
  vi.resetModules()
  mocks.native = native
  mocks.auth.currentUser = null
  mocks.observer = null
  mocks.popup.mockReset()
  mocks.redirect.mockReset()
  mocks.nativeGoogle.mockReset()
  mocks.signInCredential.mockReset()
  mocks.emailSignIn.mockReset()
  mocks.emailRegister.mockReset()
  mocks.setPersistence.mockReset().mockResolvedValue()
  mocks.getRedirectResult.mockReset().mockResolvedValue(null)
  mocks.onAuthStateChanged.mockClear()
  if (deferRedirect) {
    mocks.getRedirectResult.mockImplementation(() => new Promise(resolve => { mocks.finishRedirect = resolve }))
  }
  if (deferObserver) {
    mocks.onAuthStateChanged.mockImplementation((_auth, next) => {
      mocks.finishObserver = next
      return () => {}
    })
  }
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value)
  return import('./firebase-client.js')
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('Firebase Google sign-in flow', () => {
  it('uses popup as the primary Web flow on all browsers', async () => {
    const client = await loadClient(false)
    mocks.popup.mockResolvedValue({ user: mocks.user })
    const result = await client.firebaseGoogleSignIn()
    expect(mocks.popup).toHaveBeenCalledTimes(1)
    expect(mocks.redirect).not.toHaveBeenCalled()
    expect(result).toMatchObject({ uid: mocks.user.uid, email: mocks.user.email })
  })

  it('uses redirect only when the Web popup is explicitly blocked', async () => {
    const client = await loadClient(false)
    mocks.popup.mockRejectedValue(Object.assign(new Error('blocked'), { code: 'auth/popup-blocked' }))
    mocks.redirect.mockResolvedValue()
    expect(await client.firebaseGoogleSignIn()).toBeNull()
    expect(mocks.redirect).toHaveBeenCalledTimes(1)
  })

  it('surfaces other popup errors without silently switching to redirect', async () => {
    const client = await loadClient(false)
    const error = Object.assign(new Error('unauthorized domain'), { code: 'auth/unauthorized-domain' })
    mocks.popup.mockRejectedValue(error)
    await expect(client.firebaseGoogleSignIn()).rejects.toBe(error)
    expect(mocks.redirect).not.toHaveBeenCalled()
  })

  it('waits for redirect restoration and the first auth-state event before resolving', async () => {
    const client = await loadClient(false, { deferRedirect: true, deferObserver: true })
    const ready = client.firebaseAuthReady()
    // setPersistence settles before the redirect result is requested; wait for that request to
    // start instead of assuming a fixed number of microtasks in the Firebase SDK.
    await vi.waitFor(() => expect(mocks.finishRedirect).toBeTypeOf('function'))
    let settled = false
    ready.then(() => { settled = true })
    await Promise.resolve()
    expect(settled).toBe(false)
    mocks.finishRedirect({ user: mocks.user })
    mocks.auth.currentUser = mocks.user
    mocks.finishObserver(mocks.user)
    await expect(ready).resolves.toMatchObject({ uid: mocks.user.uid })
  })
})

describe('Firebase Authentication in native Android', () => {
  it('exchanges the native Google ID token into the shared Firebase JS Auth session', async () => {
    const client = await loadClient(true)
    mocks.nativeGoogle.mockResolvedValue({ credential: { idToken: 'google-id-token' } })
    mocks.signInCredential.mockResolvedValue({ user: mocks.user })
    const result = await client.firebaseGoogleSignIn()
    expect(mocks.nativeGoogle).toHaveBeenCalledWith({ skipNativeAuth: true })
    expect(mocks.signInCredential).toHaveBeenCalledWith(mocks.auth, {
      providerId: 'google.com', idToken: 'google-id-token',
    })
    expect(mocks.popup).not.toHaveBeenCalled()
    expect(mocks.redirect).not.toHaveBeenCalled()
    expect(result).toMatchObject({ uid: mocks.user.uid })
  })


  it('does not mislabel a native authentication UNIMPLEMENTED error as a missing plugin', async () => {
    const client = await loadClient(true)
    const nativeError = Object.assign(new Error('Google sign-in is not implemented for this provider configuration'), {
      code: 'UNIMPLEMENTED',
    })
    mocks.nativeGoogle.mockRejectedValue(nativeError)
    await expect(client.firebaseGoogleSignIn()).rejects.toBe(nativeError)
    expect(client.firebaseErrorCode(nativeError)).toBe('native-auth-error')
    expect(client.firebaseError(nativeError)).toContain('operação não disponível')
    expect(client.firebaseError(nativeError)).not.toContain('bridge Android não registrou')
  })

  it('reports a missing native bridge separately from native authentication failures', async () => {
    const client = await loadClient(true)
    const bridgeError = Object.assign(new Error('Plugin FirebaseAuthentication not implemented on this platform'), {
      code: 'UNIMPLEMENTED',
    })
    mocks.nativeGoogle.mockRejectedValue(bridgeError)
    const error = await client.firebaseGoogleSignIn().catch(value => value)
    expect(error).toMatchObject({ code: 'UNIMPLEMENTED', message: 'Plugin FirebaseAuthentication not implemented on this platform' })
    expect(error.nativeBridgeDiagnostics).toMatchObject({ isNativePlatform: true, importedFirebaseAuthenticationAvailable: true })
    expect(client.firebaseError(error)).toContain('err.code: UNIMPLEMENTED')
    expect(client.firebaseError(error)).toContain('signInWithGoogle')
  })

  it('preserves the native ID-token exchange contract and email/password isolation', async () => {
    const client = await loadClient(true)
    mocks.nativeGoogle.mockResolvedValue({ credential: { idToken: 'google-id-token' } })
    mocks.signInCredential.mockResolvedValue({ user: mocks.user })
    await client.firebaseGoogleSignIn()
    expect(mocks.nativeGoogle).toHaveBeenCalledWith({ skipNativeAuth: true })
    expect(mocks.signInCredential).toHaveBeenCalledTimes(1)
    expect(mocks.popup).not.toHaveBeenCalled()
    expect(mocks.redirect).not.toHaveBeenCalled()
  })

  it('keeps email/password on Firebase JS Auth and never calls the native plugin', async () => {
    const client = await loadClient(true)
    mocks.emailSignIn.mockResolvedValue({ user: mocks.user })
    await client.firebaseEmailSignIn(' pessoa@example.com ', 'senha123')
    expect(mocks.emailSignIn).toHaveBeenCalledWith(mocks.auth, 'pessoa@example.com', 'senha123')
    expect(mocks.nativeGoogle).not.toHaveBeenCalled()
  })
})
