import {
  createUserWithEmailAndPassword,
  deleteUser,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth'
import {
  doc,
  runTransaction,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore'
import {
  deleteObject,
  ref,
  uploadBytes,
} from 'firebase/storage'
import { firebaseAuth } from '../firebase/auth'
import { firestore } from '../firebase/firestore'
import { firebaseStorage } from '../firebase/storage'
import { normalizeUsername, validateDisplayName, validateUsername } from '../utils/validation'
import { getStorageDownloadUrl } from './storageService'

const avatarLimitBytes = 5 * 1024 * 1024
const avatarMimeTypes = ['image/jpeg', 'image/png', 'image/webp']

export class UsernameUnavailableError extends Error {
  constructor() {
    super('That username is already taken. Choose another username.')
    this.name = 'UsernameUnavailableError'
  }
}

function requireAuth() {
  if (!firebaseAuth) {
    throw new Error('Firebase is not configured. Follow the setup instructions first.')
  }
  return firebaseAuth
}

function requireFirestore() {
  if (!firestore) {
    throw new Error('Firebase is not configured. Follow the setup instructions first.')
  }
  return firestore
}

function requireStorage() {
  if (!firebaseStorage) {
    throw new Error('Firebase is not configured. Follow the setup instructions first.')
  }
  return firebaseStorage
}

export async function registerAccount(input: {
  displayName: string
  username: string
  email: string
  password: string
}): Promise<void> {
  const displayName = input.displayName.trim()
  const username = normalizeUsername(input.username)
  const displayNameError = validateDisplayName(displayName)
  const usernameError = validateUsername(username)

  if (displayNameError) throw new Error(displayNameError)
  if (usernameError) throw new Error(usernameError)
  if (input.password.length < 8) {
    throw new Error('Choose a password with at least 8 characters.')
  }

  const auth = requireAuth()
  const database = requireFirestore()
  const credential = await createUserWithEmailAndPassword(
    auth,
    input.email.trim().toLowerCase(),
    input.password,
  )

  try {
    const usernameRef = doc(database, 'usernames', username)
    const profileRef = doc(database, 'players', credential.user.uid)

    await runTransaction(database, async (transaction) => {
      const usernameSnapshot = await transaction.get(usernameRef)
      if (usernameSnapshot.exists()) {
        throw new UsernameUnavailableError()
      }

      transaction.set(usernameRef, {
        uid: credential.user.uid,
        createdAt: serverTimestamp(),
      })
      transaction.set(profileRef, {
        username,
        displayName,
        joinedAt: serverTimestamp(),
        avatarPath: null,
      })
    })
  } catch (error) {
    try {
      await deleteUser(credential.user)
    } catch (cleanupError) {
      const cleanupMessage =
        cleanupError instanceof Error ? cleanupError.message : 'unknown cleanup error'
      throw new AggregateError(
        [error, cleanupError],
        `Could not finish registration, and the temporary account could not be removed. ${cleanupMessage}`,
        { cause: cleanupError },
      )
    }
    throw error
  }
}

export async function signIn(email: string, password: string): Promise<void> {
  await signInWithEmailAndPassword(
    requireAuth(),
    email.trim().toLowerCase(),
    password,
  )
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(requireAuth())
}

export async function sendPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(requireAuth(), email.trim().toLowerCase())
}

export async function getAvatarDownloadUrl(path: string | null): Promise<string | null> {
  if (!path) return null
  return getStorageDownloadUrl(path)
}

export async function uploadPlayerAvatar(
  user: User,
  file: File,
  previousAvatarPath: string | null,
): Promise<{ path: string; previousImageRemoved: boolean }> {
  if (!avatarMimeTypes.includes(file.type)) {
    throw new Error('Choose a JPG, PNG, or WebP image.')
  }
  if (file.size > avatarLimitBytes) {
    throw new Error('Profile pictures must be 5 MB or smaller.')
  }

  const extensionByMimeType: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
  }
  const database = requireFirestore()
  const storage = requireStorage()
  const path = `profile-avatars/${user.uid}/${crypto.randomUUID()}.${extensionByMimeType[file.type]}`
  const imageRef = ref(storage, path)

  await uploadBytes(imageRef, file, { contentType: file.type })

  try {
    await updateDoc(doc(database, 'players', user.uid), {
      avatarPath: path,
      updatedAt: serverTimestamp(),
    })
  } catch (error) {
    try {
      await deleteObject(imageRef)
    } catch (cleanupError) {
      const cleanupMessage =
        cleanupError instanceof Error ? cleanupError.message : 'unknown cleanup error'
      throw new AggregateError(
        [error, cleanupError],
        `The profile picture could not be saved, and its uploaded file could not be removed. ${cleanupMessage}`,
        { cause: cleanupError },
      )
    }
    throw error
  }

  let previousImageRemoved = true
  if (
    previousAvatarPath
    && previousAvatarPath.startsWith(`profile-avatars/${user.uid}/`)
  ) {
    try {
      await deleteObject(ref(storage, previousAvatarPath))
    } catch {
      previousImageRemoved = false
    }
  }

  return { path, previousImageRemoved }
}
