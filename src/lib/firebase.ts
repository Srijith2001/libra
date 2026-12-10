import { getApps, initializeApp } from 'firebase/app'
import { getAuth, GoogleAuthProvider } from 'firebase/auth'
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore'

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
}

/** True once the Firebase web config is set (see .env.example). Until then the app shows sample books. */
export const firebaseReady = Boolean(config.apiKey && config.projectId && config.appId)

const app = firebaseReady ? (getApps()[0] ?? initializeApp(config)) : null

export const auth = app ? getAuth(app) : null
export const googleProvider = new GoogleAuthProvider()

// Offline cache: shelves load instantly and keep working without a connection, then sync.
export const db = app
  ? initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })
  : null
