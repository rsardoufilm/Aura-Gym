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

// Return a stable code for UI messaging without conflating native bridge lookup with
// Firebase/OAuth failures. Capacitor can use UNIMPLEMENTED for method-level failures too.
export function firebaseErrorCode(error) {
  const code = String(error?.code || error?.errorCode || '')
  if (code !== 'UNIMPLEMENTED') return code
  const message = String(error?.message || '')
  const method = String(error?.methodName || error?.data?.methodName || '')
  return /plugin.*(not implemented|not found|not registered)|FirebaseAuthentication.*(not implemented|not found|not registered)/i.test(message)
    && (!method || method === 'signInWithGoogle')
    ? 'firebase-authentication-plugin-unavailable'
    : 'native-auth-error'
}

export function firebaseError(error) {
  // Capacitor wraps native exceptions with a plugin/method context. Keep that context so an
  // OAuth/configuration failure is never reported as a missing native module.
  const nativeCode = String(error?.code || error?.errorCode || '')
  const nativeMessage = String(error?.message || '')
  const effectiveCode = firebaseErrorCode(error)
  const isBridgeUnimplemented = effectiveCode === 'firebase-authentication-plugin-unavailable'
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
    'auth/web-storage-unsupported': 'O navegador bloqueou o armazenamento necessário ao login. Atualize o navegador ou tente novamente.',
    'auth/operation-not-supported-in-this-environment': 'Este navegador não concluiu o login Google. Tente novamente ou use e-mail e senha.',
    'auth/redirect-cancelled-by-user': 'O login Google foi interrompido antes de terminar.',
    'auth/popup-closed-by-user': 'A janela de login foi fechada antes da conclusão.',
    'auth/popup-blocked': 'O navegador bloqueou a janela de login. Tente novamente.',
    'auth/unauthorized-domain': 'Este domínio não está autorizado no Firebase Authentication.',
    'auth/operation-not-allowed': 'Este método de login ainda não está ativado no Firebase.',
    'SIGN_IN_CANCELED': 'Login cancelado.',
    'CREDENTIAL_NOT_AVAILABLE': 'Nenhuma conta Google disponível neste aparelho. Adicione uma conta Google e tente novamente.',
    'firebase-authentication-plugin-unavailable': 'O bridge Android não registrou FirebaseAuthentication.signInWithGoogle neste APK. Reinstale a versão mais recente.',
    'native-auth-error': 'O login Google nativo retornou uma operação não disponível (UNIMPLEMENTED). Confira a configuração do provedor Google e dos serviços Google no Android.',
    'google-id-token-missing': 'O Google não retornou o token necessário para concluir o login.',
    'native-auth-error': 'O login Google nativo retornou uma operação não disponível. Detalhes: UNIMPLEMENTED. Confira os serviços Google e a configuração OAuth do aplicativo.',
    'auth/invalid-credential': 'A credencial Google não foi aceita pelo Firebase. Confira o SHA-1/SHA-256 e o cliente OAuth Android cadastrado no projeto.',
    'auth/operation-not-allowed': 'O provedor Google não está habilitado no Firebase Authentication.',
    'auth/network-request-failed': 'Sem conexão. Confira sua internet e tente novamente.',
  }
  if (isBridgeUnimplemented) {
    return 'O bridge Android não disponibilizou o método FirebaseAuthentication.signInWithGoogle. Reinstale o APK gerado após a sincronização nativa.'
  }
  if (effectiveCode === 'native-auth-error') {
    return messages[effectiveCode]
  }
  return messages[effectiveCode] || nativeMessage || 'Não foi possível entrar agora. Tente novamente.'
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
      const code = cause?.code || cause?.errorCode
      const message = String(cause?.message || '')
      // Capacitor's UNIMPLEMENTED is also used by plugin methods that intentionally do not
      // exist on a platform. Do not turn every such response into "plugin not registered".
      // Only a bridge/plugin lookup error with an explicit registration signature is missing.
      const bridgeMissing = code === 'UNIMPLEMENTED'
        && /plugin.*(not implemented|not found|not registered)|FirebaseAuthentication.*(not implemented|not found|not registered)/i.test(message)
      if (bridgeMissing) {
        const error = new Error('Capacitor could not resolve FirebaseAuthentication.signInWithGoogle.')
        error.code = 'firebase-authentication-plugin-unavailable'
        error.cause = cause
        throw error
      }
      console.error('[WakeUp Muscle] Native Google sign-in failed:', {
        code: code || 'unknown',
        message,
      })
      throw cause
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
