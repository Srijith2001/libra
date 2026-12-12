import { Capacitor } from '@capacitor/core'
import { type Auth, GoogleAuthProvider, signInWithCredential, signInWithPopup, signOut } from 'firebase/auth'

/** True inside the Android app, false on the website. */
export const isNative = Capacitor.isNativePlatform()

/** Google sign-in: a popup on the web; Android's own account picker in the app (popups don't work in an app's web view). */
export async function signInWithGoogle(auth: Auth, provider: GoogleAuthProvider) {
  if (!isNative) return signInWithPopup(auth, provider)
  const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication')
  const result = await FirebaseAuthentication.signInWithGoogle()
  const idToken = result.credential?.idToken
  if (!idToken) throw new Error('Google sign-in was cancelled')
  return signInWithCredential(auth, GoogleAuthProvider.credential(idToken))
}

export async function signOutEverywhere(auth: Auth) {
  if (isNative) {
    const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication')
    await FirebaseAuthentication.signOut().catch(() => {})
  }
  return signOut(auth)
}

/**
 * Scans one book barcode with Google's scanner (fast, works in low light, no camera permission prompt).
 * Returns the code, or null if the person backed out.
 */
export async function nativeScanIsbn(): Promise<string | null> {
  const { BarcodeScanner, BarcodeFormat } = await import('@capacitor-mlkit/barcode-scanning')
  const { available } = await BarcodeScanner.isGoogleBarcodeScannerModuleAvailable()
  if (!available) await BarcodeScanner.installGoogleBarcodeScannerModule()
  try {
    const { barcodes } = await BarcodeScanner.scan({ formats: [BarcodeFormat.Ean13] })
    return barcodes.map((b) => b.rawValue ?? "").find((v) => /^97[89]\d{10}$/.test(v)) ?? null
  } catch {
    return null // cancelled
  }
}

/** Android back button closes whatever is open, else leaves the app. */
export async function onBackButton(handler: () => boolean) {
  if (!isNative) return () => {}
  const { App } = await import('@capacitor/app')
  const sub = await App.addListener('backButton', () => { if (!handler()) App.exitApp() })
  return () => sub.remove()
}
