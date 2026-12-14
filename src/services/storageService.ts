import { getDownloadURL, ref } from 'firebase/storage'
import { firebaseStorage } from '../firebase/storage'

export async function getStorageDownloadUrl(path: string): Promise<string> {
  if (!firebaseStorage) {
    throw new Error('Firebase Storage is not configured.')
  }
  return getDownloadURL(ref(firebaseStorage, path))
}
