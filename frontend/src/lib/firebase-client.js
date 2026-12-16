// Shared Firebase client for PWA and Capacitor.
// Native Google consent uses Credential Manager; its ID token is exchanged into this JS Auth
// instance so Firestore and the PWA use the same Firebase user and persistence.
import { initializeApp, getApps } from 'firebase/app'
import {
  getAuth, initializeAuth, indexedDBLocalPersistence, onAuthStateChanged,
  setPersistence, browserLocalPersistence, GoogleAuthProvider, signInWithCredential,
  signInWithPopup, signInWithRedirect, getRedirectResult,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, updateProfile, signOut,
} from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'
import { Capacitor } from '@capacitor/core'
// Register the Capacitor JS proxy during application startup. A late dynamic import can leave
// the native bridge without the plugin proxy on cold Android launches.
import { FirebaseAuthentication } from '@capacitor-firebase/authentication'
import { DEMO } from './demo.js'

const env = import.meta.env || {}
export const FIREBASE_WEB_PLATFORM = !DEMO
const required = [
  'VITE_FIREBASE_API_KEY', 'VITE_FIREBASE_AUTH_DOMAIN', 'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET', 'VITE_FIREBASE_MESSAGING_SENDER_ID', 'VITE_FIREBASE_APP_ID',
]
const missing = required.filter(key => !env[key])
export const FIREBASE_WEB_CONFIGURED = FIREBASE_WEB_PLATFORM && missing.length === 0
export const FIREBASE_MISSING_CONFIG = missing
export const FIREBASE_NATIVE = (() => {
  try { return Capacitor.isNativePlatform() } catch { return false }
})()

let app = null
let auth = null
let db = null
let authReady = Promise.resolve(null)
let redirectRestoreError = null
let redirectResultUser = null
let initialAuthUser = null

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
    if (FIREBASE_NATIVE) {
      try { auth = initializeAuth(app, { persistence: indexedDBLocalPersistence }) }
      catch (error) {
        if (error?.code === 'auth/already-initialized') auth = getAuth(app)
        else {
          // A WebView without IndexedDB must still be able to authenticate with Firebase.
          console.warn('[WakeUp Muscle] IndexedDB persistence unavailable; using Firebase default persistence:', error?.code || error)
          auth = getAuth(app)
        }
      }
    } else {
      auth = getAuth(app)
    }
    db = getFirestore(app)
    authReady = (async () => {
      // Start observing immediately. App boot waits for this promise before it can render Login.
      const initialState = new Promise(resolve => {
        let unsubscribe = () => {}
        let settled = false
        const finish = user => {
          if (settled) return
          settled = true
          initialAuthUser = user || null
          unsubscribe()
          resolve(initialAuthUser)
        }
        unsubscribe = onAuthStateChanged(auth, finish, error => {
          if (!redirectRestoreError) redirectRestoreError = error
          console.error('[WakeUp Muscle] Firebase session restore failed:', error?.code || error)
          finish(null)
        })
      })

      // Restore an older/in-flight redirect only after the observer is attached. Redirect is
      // never the primary Web login flow; popup-blocked is its only new fallback.
      if (!FIREBASE_NATIVE) {
        try {
          await setPersistence(auth, browserLocalPersistence)
        } catch (error) {
          redirectRestoreError = error
          console.error('[WakeUp Muscle] Firebase persistence setup failed:', error?.code || error)
        }
        try {
          const result = await getRedirectResult(auth)
          redirectResultUser = result?.user || null
        } catch (error) {
          redirectRestoreError = error
          console.error('[WakeUp Muscle] Google redirect could not be completed:', error?.code || error)
        }
      }

      await initialState
      return auth.currentUser || redirectResultUser || initialAuthUser || null
    })()
  } catch (error) {
    console.error('[WakeUp Muscle] Firebase initialization failed:', error)
    app = auth = db = null
    authReady = Promise.resolve(null)
  }
}

export { app, auth, db }
export const FIREBASE_WEB_READY = FIREBASE_WEB_CONFIGURED && !!auth && !!db

export function firebaseUser(user) {
  if (!user) return null
  return {
    id: user.uid, uid: user.uid,
    name: user.displayName || user.email?.split('@')[0] || 'Usuário WakeUp Muscle',
    email: user.email || '', photoURL: user.photoURL || null,
    provider: user.providerData?.[0]?.providerId || 'password', admin: false,
  }
}

export async function firebaseAuthReady() {
  if (!auth) return null
  const restored = await authReady.catch(() => null)
  return firebaseUser(auth.currentUser || redirectResultUser || restored || initialAuthUser)
}

export function firebaseRedirectRestoreError() {
  return redirectRestoreError
}

export async function currentFirebaseUser() {
  return firebaseAuthReady()
}

// Capture the actual native bridge shape without assuming Capacitor exposes its plugin registry.
// The imported proxy is authoritative; Capacitor.Plugins is included only as an additional clue.
export function firebaseNativeBridgeDiagnostics() {
  let nativePlatform = false
  try { nativePlatform = Capacitor.isNativePlatform() } catch { /* Keep diagnostic collection safe. */ }
  const capacitorPlugins = Capacitor?.Plugins || null
  const registeredPlugin = capacitorPlugins?.FirebaseAuthentication || null
  const importedProxy = FirebaseAuthentication || null
  const methodNames = ['signInWithGoogle', 'getCurrentUser', 'getIdToken']
  const detectedMethods = Object.fromEntries(methodNames.map(name => [name, typeof importedProxy?.[name]]))
  const registeredMethods = Object.fromEntries(methodNames.map(name => [name, typeof registeredPlugin?.[name]]))
  return {
    isNativePlatform: nativePlatform,
    capacitorPluginsAvailable: !!capacitorPlugins,
    capacitorPluginNames: capacitorPlugins ? Object.keys(capacitorPlugins) : [],
    capacitorFirebaseAuthenticationAvailable: !!registeredPlugin,
    capacitorFirebaseAuthenticationKeys: registeredPlugin ? Object.keys(registeredPlugin) : [],
    importedFirebaseAuthenticationAvailable: !!importedProxy,
    importedFirebaseAuthenticationKeys: importedProxy ? Object.keys(importedProxy) : [],
    importedMethods: detectedMethods,
    capacitorRegisteredMethods: registeredMethods,
  }
}

function attachNativeDiagnostics(error) {
  const original = error instanceof Error ? error : new Error(String(error ?? 'Unknown native error'))
  const enriched = new Error(original.message || 'Native Google sign-in failed', { cause: original })
  enriched.name = original.name || 'Error'
  enriched.code = original.code || original.errorCode || 'UNKNOWN'
  enriched.errorCode = original.errorCode || original.code || 'UNKNOWN'
  enriched.methodName = original.methodName || original.data?.methodName || null
  enriched.nativeErrorData = original.data ?? null
  enriched.nativeBridgeDiagnostics = firebaseNativeBridgeDiagnostics()
  return enriched
}

// Keep the original plugin code/message intact; UNIMPLEMENTED can mean a method-level native
// failure and must never be rewritten as a missing-plugin diagnosis.
export function firebaseErrorCode(error) {
  const code = String(error?.code || error?.errorCode || '')
  if (code !== 'UNIMPLEMENTED') return code
  const message = String(error?.message || '')
  const method = String(error?.methodName || error?.data?.methodName || '')
  const looksLikeMissingPlugin = /plugin.*(not implemented|not found|not registered)|FirebaseAuthentication.*(not implemented|not found|not registered)/i.test(message)
  return looksLikeMissingPlugin && (!method || method === 'signInWithGoogle')
    ? 'firebase-authentication-plugin-unavailable'
    : 'native-auth-error'
}

export function firebaseError(error) {
  if (error?.nativeBridgeDiagnostics) {
    const diagnostics = error.nativeBridgeDiagnostics
    const safeJson = value => {
      try { return JSON.stringify(value, null, 2) } catch { return String(value) }
    }
    return [
      'Falha no login Google nativo (Android).',
      `err.code: ${error.code || error.errorCode || 'UNKNOWN'}`,
      `err.message: ${error.message || 'Sem mensagem retornada pelo plugin.'}`,
      `methodName: ${error.methodName || 'não informado'}`,
      'Diagnóstico do bridge:',
      safeJson(diagnostics),
      error.nativeErrorData ? `err.data: ${safeJson(error.nativeErrorData)}` : null,
    ].filter(Boolean).join('\\n')
  }
  const code = firebaseErrorCode(error)
  const messages = {
    'auth/invalid-email': 'Confira o endereço de e-mail.',
    'auth/user-disabled': 'Esta conta foi desativada.',
    'auth/user-not-found': 'Não encontramos uma conta com esse e-mail.',
    'auth/wrong-password': 'A senha não confere.',
    'auth/invalid-credential': 'A credencial Google não foi aceita pelo Firebase. Confira o SHA-1/SHA-256 e o cliente OAuth Android cadastrado no projeto.',
    'auth/email-already-in-use': 'Este e-mail já está cadastrado. Entre na sua conta.',
    'auth/weak-password': 'Escolha uma senha com pelo menos 6 caracteres.',
    'auth/too-many-requests': 'Muitas tentativas. Aguarde um pouco e tente novamente.',
    'auth/network-request-failed': 'Sem conexão. Confira sua internet e tente novamente.',
    'auth/web-storage-unsupported': 'O navegador bloqueou o armazenamento necessário ao login. Atualize o navegador ou tente novamente.',
    'auth/operation-not-supported-in-this-environment': 'Este navegador não concluiu o login Google. Tente novamente ou use e-mail e senha.',
    'auth/redirect-cancelled-by-user': 'O login Google foi interrompido antes de terminar.',
    'auth/popup-closed-by-user': 'A janela de login foi fechada antes da conclusão.',
    'auth/popup-blocked': 'O navegador bloqueou a janela de login. Tente novamente.',
    'auth/unauthorized-domain': 'Este domínio não está autorizado no Firebase Authentication.',
    'auth/operation-not-allowed': 'O provedor Google não está habilitado no Firebase Authentication.',
    'SIGN_IN_CANCELED': 'Login cancelado.',
    'CREDENTIAL_NOT_AVAILABLE': 'Nenhuma conta Google disponível neste aparelho. Adicione uma conta Google e tente novamente.',
    'google-id-token-missing': 'O Google não retornou o token necessário para concluir o login.',
    'native-auth-error': 'O login Google nativo retornou uma operação não disponível (UNIMPLEMENTED). Confira a configuração do provedor Google e dos serviços Google no Android.',
  }
  return messages[code] || error?.message || 'Não foi possível entrar agora. Tente novamente.'
}

function requireFirebase() {
  if (!auth || !db) {
    const error = new Error('Firebase não está configurado neste aplicativo.')
    error.code = 'firebase-not-configured'
    throw error
  }
}

export async function firebaseGoogleSignIn() {
  requireFirebase()
  if (FIREBASE_NATIVE) {
    // Call the registered proxy directly. The native bridge rejection is authoritative; a
    // preflight availability check can produce a false negative before plugin metadata settles.
    let result
    try {
      result = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true })
    } catch (cause) {
      const diagnosticError = attachNativeDiagnostics(cause)
      console.error('[WakeUp Muscle] Native Google sign-in failed:', diagnosticError)
      throw diagnosticError
    }
    const idToken = result?.credential?.idToken
    if (!idToken) {
      const error = new Error('O Google não retornou um token de autenticação válido.')
      error.code = 'google-id-token-missing'
      throw error
    }
    const credential = GoogleAuthProvider.credential(idToken)
    const signed = await signInWithCredential(auth, credential)
    return firebaseUser(signed.user)
  }
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  // Popup is primary on every Web browser, including mobile. Redirect is only a fallback when
  // the browser explicitly blocks the popup; other Firebase errors must remain visible.
  try {
    const result = await signInWithPopup(auth, provider)
    return firebaseUser(result.user)
  } catch (error) {
    if (error?.code === 'auth/popup-blocked') {
      await signInWithRedirect(auth, provider)
      return null
    }
    throw error
  }
}

export async function firebaseEmailSignIn(email, password) {
  // E-mail/senha usa exclusivamente o Firebase JS Auth no WebView e na PWA.
  // Não importar nem invocar FirebaseAuthentication (plugin nativo) neste provedor.
  requireFirebase()
  const result = await signInWithEmailAndPassword(auth, email.trim(), password)
  return firebaseUser(result.user)
}

export async function firebaseEmailRegister(email, password) {
  // Cadastro segue o Firebase JS Auth em Android e Web; o plugin nativo é exclusivo do Google.
  requireFirebase()
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password)
  const displayName = email.trim().split('@')[0] || 'Usuário WakeUp Muscle'
  try { await updateProfile(result.user, { displayName }) } catch (error) {
    console.warn('[WakeUp Muscle] Account created, but display name could not be saved:', error?.code || error)
  }
  return firebaseUser(result.user)
}

export async function firebaseSignOut() {
  if (!auth) {
    const error = new Error('Firebase Authentication is not available.')
    error.code = 'firebase-not-configured'
    throw error
  }
  await signOut(auth)
}
