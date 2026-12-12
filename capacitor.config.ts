import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.srijith2001.libra',
  appName: 'Libra',
  webDir: 'dist',
  backgroundColor: '#05070C',
  android: { backgroundColor: '#05070C' },
  plugins: {
    FirebaseAuthentication: {
      // Google sign-in happens natively; the web Firebase SDK is then signed in with the same Google token.
      skipNativeAuth: true,
      providers: ['google.com'],
    },
  },
}

export default config
