import { getFirestore } from 'firebase/firestore'
import { firebaseApp } from './app'

export const firestore = firebaseApp ? getFirestore(firebaseApp) : null
