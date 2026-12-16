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
      if (!FIREBASE_NATIVE) {
        await setPersistence(auth, browserLocalPersistence)
        try { await getRedirectResult(auth) } catch (error) {
          console.warn('[WakeUp Muscle] Google redirect could not be completed:', error?.code || error)
        }
      }
      return await new Promise(resolve => {
        let unsubscribe = () => {}
        unsubscribe = onAuthStateChanged(auth, user => {
          unsubscribe()
          resolve(user || null)
        }, error => {
          unsubscribe()
          console.error('[WakeUp Muscle] Firebase session restore failed:', error)
          resolve(null)
        })
      })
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

export async function currentFirebaseUser() {
  if (!auth) return null
  const restored = await authReady.catch(() => null)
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
    'SIGN_IN_CANCELED': 'Login cancelado.',
    'CREDENTIAL_NOT_AVAILABLE': 'Nenhuma conta Google disponível neste aparelho. Adicione uma conta Google e tente novamente.',
  }
  return messages[error?.code] || error?.message || 'Não foi possível entrar agora. Tente novamente.'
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
    // The package is statically imported above so its JS plugin proxy is registered before
    // the first native call, including cold starts where the bridge initializes asynchronously.
    if (!Capacitor.isPluginAvailable('FirebaseAuthentication')) {
      const error = new Error('O recurso de login Google não foi inicializado neste APK. Atualize o aplicativo e tente novamente.')
      error.code = 'firebase-authentication-plugin-unavailable'
      throw error
    }
    const result = await FirebaseAuthentication.signInWithGoogle({ skipNativeAuth: true })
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
  const mobileBrowser = /Android|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent || '')
  if (mobileBrowser) {
    await signInWithRedirect(auth, provider)
    return null
  }
  try {
    const result = await signInWithPopup(auth, provider)
    return firebaseUser(result.user)
  } catch (error) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(error?.code)) {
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
