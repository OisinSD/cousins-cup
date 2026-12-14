import { getStorage } from 'firebase/storage'
import { firebaseApp } from './app'

export const firebaseStorage = firebaseApp ? getStorage(firebaseApp) : null
