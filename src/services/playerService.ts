import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore'
import type { PlayerProfile } from '../types/domain'
import { firestore } from '../firebase/firestore'
import { validateDisplayName } from '../utils/validation'

function requireFirestore() {
  if (!firestore) {
    throw new Error('Firebase is not configured. Follow the setup instructions first.')
  }
  return firestore
}

function timestampToDate(value: unknown, fieldName: string): Date {
  if (
    typeof value !== 'object'
    || value === null
    || !('toDate' in value)
    || typeof value.toDate !== 'function'
  ) {
    throw new Error(`Player profile is missing a valid ${fieldName} timestamp.`)
  }
  return value.toDate()
}

function parsePlayerProfile(id: string, data: DocumentData): PlayerProfile {
  if (typeof data.username !== 'string' || typeof data.displayName !== 'string') {
    throw new Error(`Player profile "${id}" is missing its name or username.`)
  }
  if (
    data.avatarPath !== null
    && data.avatarPath !== undefined
    && typeof data.avatarPath !== 'string'
  ) {
    throw new Error(`Player profile "${id}" has an invalid avatar path.`)
  }

  return {
    id,
    username: data.username,
    displayName: data.displayName,
    joinedAt: timestampToDate(data.joinedAt, 'joinedAt'),
    avatarPath: data.avatarPath ?? null,
  }
}

export async function getPlayerProfile(userId: string): Promise<PlayerProfile | null> {
  const profileRef = doc(requireFirestore(), 'players', userId)
  const snapshot = await getDoc(profileRef)
  if (!snapshot.exists()) return null
  return parsePlayerProfile(snapshot.id, snapshot.data())
}

export async function getPlayerDirectory(): Promise<PlayerProfile[]> {
  const playersQuery = query(
    collection(requireFirestore(), 'players'),
    orderBy('displayName', 'asc'),
  )
  const snapshots = await getDocs(playersQuery)
  return snapshots.docs.map((snapshot) =>
    parsePlayerProfile(snapshot.id, snapshot.data()),
  )
}

export async function getPlayersByIds(
  playerIds: readonly string[],
): Promise<Map<string, PlayerProfile>> {
  const uniqueIds = [...new Set(playerIds)].filter(Boolean)
  const playersById = new Map<string, PlayerProfile>()

  for (let index = 0; index < uniqueIds.length; index += 30) {
    const batch = uniqueIds.slice(index, index + 30)
    const playersQuery = query(
      collection(requireFirestore(), 'players'),
      where(documentId(), 'in', batch),
    )
    const snapshots = await getDocs(playersQuery)
    for (const snapshot of snapshots.docs) {
      playersById.set(snapshot.id, parsePlayerProfile(snapshot.id, snapshot.data()))
    }
  }

  return playersById
}

export async function updatePlayerDisplayName(
  userId: string,
  value: string,
): Promise<void> {
  const displayName = value.trim()
  const validationError = validateDisplayName(displayName)
  if (validationError) throw new Error(validationError)

  await updateDoc(doc(requireFirestore(), 'players', userId), {
    displayName,
    updatedAt: serverTimestamp(),
  })
}
