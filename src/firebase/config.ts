import type { FirebaseOptions } from 'firebase/app'

const configValues = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() ?? '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() ?? '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() ?? '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() ?? '',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() ?? '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() ?? '',
}

const measurementId = import.meta.env.VITE_FIREBASE_MEASUREMENT_ID?.trim()

export const missingFirebaseVariables = Object.entries(configValues)
  .filter(([, value]) => value.length === 0)
  .map(
    ([key]) =>
      `VITE_FIREBASE_${key.replace(/[A-Z]/g, (letter) => `_${letter}`).toUpperCase()}`,
  )

export const firebaseConfigured = missingFirebaseVariables.length === 0

export const firebaseConfig: FirebaseOptions | null = firebaseConfigured
  ? {
      ...configValues,
      ...(measurementId ? { measurementId } : {}),
    }
  : null
