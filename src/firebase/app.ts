import { getApp, getApps, initializeApp } from 'firebase/app'
import { firebaseConfig } from './config'

export const firebaseApp =
  firebaseConfig === null
    ? null
    : getApps().length > 0
      ? getApp()
      : initializeApp(firebaseConfig)
