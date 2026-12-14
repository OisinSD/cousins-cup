import { getAnalytics, isSupported } from 'firebase/analytics'
import { firebaseApp } from './app'
import { firebaseConfig } from './config'

export async function initializeAnalytics(): Promise<void> {
  if (!firebaseApp || !firebaseConfig?.measurementId) return
  if (await isSupported()) getAnalytics(firebaseApp)
}
