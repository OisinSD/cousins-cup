import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore'
import { firestore } from '../firebase/firestore'
import type {
  GroupAllocationMode,
  TournamentFormat,
  TournamentGroup,
  TournamentStatus,
} from '../types/domain'
import { validateTournamentGroups } from '../utils/tournamentGroups'

const editableTournamentStatuses: readonly TournamentStatus[] = [
  'upcoming',
  'registration',
  'team-selection',
  'in-progress',
]
const tournamentFormats: readonly TournamentFormat[] = [
  'group-stage',
  'round-robin',
  'knockout',
]

function requireFirestore() {
  if (!firestore) {
    throw new Error('Firebase is not configured. Follow the setup instructions first.')
  }
  return firestore
}

export async function createTournament(input: {
  name: string
  year: number
  description: string
  format: TournamentFormat
}): Promise<string> {
  const name = input.name.trim()
  if (!name || name.length > 80) {
    throw new Error('Enter a tournament name between 1 and 80 characters.')
  }
  if (!Number.isInteger(input.year) || input.year < 1900 || input.year > 2200) {
    throw new Error('Enter a valid tournament year.')
  }
  if (!tournamentFormats.includes(input.format)) {
    throw new Error('Choose a supported tournament format.')
  }
  if (input.description.length > 500) {
    throw new Error('Tournament descriptions must be 500 characters or fewer.')
  }

  const tournamentRef = await addDoc(collection(requireFirestore(), 'tournaments'), {
    name,
    year: input.year,
    ...(input.description.trim()
      ? { description: input.description.trim() }
      : {}),
    format: input.format,
    status: 'upcoming',
    createdAt: serverTimestamp(),
  })

  return tournamentRef.id
}

export async function updateTournamentStatus(
  tournamentId: string,
  status: TournamentStatus,
): Promise<void> {
  if (!editableTournamentStatuses.includes(status)) {
    throw new Error('This tournament status cannot be set here.')
  }

  await updateDoc(doc(requireFirestore(), 'tournaments', tournamentId), {
    status,
    updatedAt: serverTimestamp(),
  })
}

export async function addTournamentParticipants(
  tournamentId: string,
  playerIds: readonly string[],
): Promise<void> {
  const uniquePlayerIds = [...new Set(playerIds)].filter(Boolean)
  if (uniquePlayerIds.length === 0) {
    throw new Error('Select at least one player to add.')
  }

  const database = requireFirestore()
  const participantRefs = uniquePlayerIds.map((playerId) =>
    doc(database, 'tournaments', tournamentId, 'participants', playerId),
  )
  const tournamentRef = doc(database, 'tournaments', tournamentId)
  const groupsRef = collection(database, 'tournaments', tournamentId, 'groups')
  const existingGroups = await getDocs(groupsRef)
  if (!existingGroups.empty) {
    throw new Error('The tournament roster is locked after groups are confirmed.')
  }

  await runTransaction(database, async (transaction) => {
    const [tournamentSnapshot, existingParticipants] =
      await Promise.all([
        transaction.get(tournamentRef),
        Promise.all(
          participantRefs.map((participantRef) => transaction.get(participantRef)),
        ),
      ])
    if (!tournamentSnapshot.exists()) {
      throw new Error('This tournament no longer exists.')
    }
    const tournament = tournamentSnapshot.data()
    if (!['upcoming', 'registration'].includes(tournament.status)) {
      throw new Error('The tournament roster is closed.')
    }
    if (tournament.groupSetupComplete === true) {
      throw new Error('The tournament roster is locked after groups are confirmed.')
    }
    if (existingParticipants.some((participant) => participant.exists())) {
      throw new Error(
        'One or more selected players have already been added. Refresh the list and try again.',
      )
    }

    for (const participantRef of participantRefs) {
      transaction.set(participantRef, {
        groupId: null,
        allocatedTeamIds: [],
        selectedTeamId: null,
        selectedTeamName: null,
        placement: null,
      })
    }
    transaction.update(tournamentRef, {
      rosterRevision: getRosterRevision(tournament.rosterRevision) + 1,
    })
  })
}

export async function updateTournamentParticipantTeamName(
  tournamentId: string,
  playerId: string,
  teamName: string,
): Promise<void> {
  const normalizedTeamName = teamName.trim()

  if (!normalizedTeamName || normalizedTeamName.length > 50) {
    throw new Error('Enter a team name between 1 and 50 characters.')
  }

  await updateDoc(
    doc(requireFirestore(), 'tournaments', tournamentId, 'participants', playerId),
    { selectedTeamName: normalizedTeamName },
  )
}

export async function removeTournamentParticipant(
  tournamentId: string,
  playerId: string,
): Promise<void> {
  const database = requireFirestore()
  const tournamentRef = doc(database, 'tournaments', tournamentId)
  const participantRef = doc(
    database,
    'tournaments',
    tournamentId,
    'participants',
    playerId,
  )
  const groupsRef = collection(database, 'tournaments', tournamentId, 'groups')
  const existingGroups = await getDocs(groupsRef)
  if (!existingGroups.empty) {
    throw new Error('The tournament roster is locked after groups are confirmed.')
  }

  await runTransaction(database, async (transaction) => {
    const [tournamentSnapshot, participantSnapshot] =
      await Promise.all([
        transaction.get(tournamentRef),
        transaction.get(participantRef),
      ])
    if (!tournamentSnapshot.exists()) {
      throw new Error('This tournament no longer exists.')
    }
    const tournament = tournamentSnapshot.data()
    if (!['upcoming', 'registration'].includes(tournament.status)) {
      throw new Error('The tournament roster is closed.')
    }
    if (tournament.groupSetupComplete === true) {
      throw new Error('The tournament roster is locked after groups are confirmed.')
    }
    if (participantSnapshot.exists()) {
      transaction.delete(participantRef)
      transaction.update(tournamentRef, {
        rosterRevision: getRosterRevision(tournament.rosterRevision) + 1,
      })
    }
  })
}

export async function confirmTournamentGroups(input: {
  tournamentId: string
  groups: readonly TournamentGroup[]
  allocationMode: GroupAllocationMode
  balanced: boolean
  qualifyingPlayersPerGroup: number | null
}): Promise<void> {
  const database = requireFirestore()
  const tournamentRef = doc(database, 'tournaments', input.tournamentId)
  const participantsRef = collection(
    database,
    'tournaments',
    input.tournamentId,
    'participants',
  )
  const groupsRef = collection(
    database,
    'tournaments',
    input.tournamentId,
    'groups',
  )
  const standingsRef = collection(
    database,
    'tournaments',
    input.tournamentId,
    'standings',
  )
  const matchesQuery = query(
    collection(database, 'matches'),
    where('tournamentId', '==', input.tournamentId),
  )
  const [
    tournamentBefore,
    participantList,
    existingGroups,
    existingStandings,
    existingMatches,
  ] = await Promise.all([
    getDoc(tournamentRef),
    getDocs(participantsRef),
    getDocs(groupsRef),
    getDocs(standingsRef),
    getDocs(matchesQuery),
  ])
  if (!tournamentBefore.exists()) {
    throw new Error('This tournament no longer exists.')
  }
  const startingRosterRevision = getRosterRevision(
    tournamentBefore.data().rosterRevision,
  )
  const startingMatchRevision = getRevision(
    tournamentBefore.data().matchRevision,
    'match',
  )
  if (!existingGroups.empty) {
    throw new Error('Groups have already been confirmed for this tournament.')
  }
  if (!existingMatches.empty) {
    throw new Error(
      'Remove or review existing fixtures before confirming group assignments.',
    )
  }
  if (!existingStandings.empty) {
    throw new Error(
      'Existing standings must be reviewed before confirming group assignments.',
    )
  }
  const participantIds = participantList.docs.map((snapshot) => snapshot.id)
  validateTournamentGroups(participantIds, input.groups, {
    balanced: input.balanced,
    qualifyingPlayersPerGroup: input.qualifyingPlayersPerGroup,
  })
  if (participantList.docs.length + input.groups.length + 1 > 500) {
    throw new Error('This group setup exceeds Firestore’s transaction write limit.')
  }

  await runTransaction(database, async (transaction) => {
    const [tournamentSnapshot, participantSnapshots] = await Promise.all([
      transaction.get(tournamentRef),
      Promise.all(participantList.docs.map((snapshot) =>
        transaction.get(snapshot.ref),
      )),
    ])
    if (!tournamentSnapshot.exists()) {
      throw new Error('This tournament no longer exists.')
    }
    const tournament = tournamentSnapshot.data()
    if (tournament.status === 'completed') {
      throw new Error('Completed tournaments cannot be changed.')
    }
    if (!['upcoming', 'registration', 'team-selection'].includes(tournament.status)) {
      throw new Error('Groups must be confirmed before the tournament starts.')
    }
    if (tournament.groupSetupComplete === true) {
      throw new Error('Groups have already been confirmed for this tournament.')
    }
    if (getRosterRevision(tournament.rosterRevision) !== startingRosterRevision) {
      throw new Error('The tournament roster changed while groups were being prepared. Refresh and try again.')
    }
    if (participantSnapshots.some((snapshot) => !snapshot.exists())) {
      throw new Error('The tournament roster changed while groups were being prepared. Refresh and try again.')
    }
    if (
      (input.allocationMode === 'single' && tournament.format !== 'round-robin')
      || (input.allocationMode !== 'single' && tournament.format !== 'group-stage')
    ) {
      throw new Error('The group allocation mode does not match the tournament format.')
    }
    if (
      !['random', 'manual', 'single'].includes(input.allocationMode)
      || typeof input.balanced !== 'boolean'
    ) {
      throw new Error('The group setup configuration is invalid.')
    }
    if (
      input.allocationMode === 'single'
        ? input.qualifyingPlayersPerGroup !== null
        : input.qualifyingPlayersPerGroup === null
    ) {
      throw new Error('Choose a valid qualifier count for this tournament format.')
    }
    const hasExistingGroupAssignments = participantSnapshots.some((snapshot) => {
      const participantData = snapshot.data()
      return participantData
        ? typeof participantData.groupId === 'string'
        : false
    })
    if (hasExistingGroupAssignments) {
      throw new Error('Some participants already have group assignments.')
    }
    if (getRevision(tournament.matchRevision, 'match') !== startingMatchRevision) {
      throw new Error('Fixtures changed while groups were being prepared. Refresh and try again.')
    }
    const currentParticipantIds = participantSnapshots.map((snapshot) => snapshot.id)
    validateTournamentGroups(participantIds, input.groups, {
      balanced: input.balanced,
      qualifyingPlayersPerGroup: input.qualifyingPlayersPerGroup,
    })
    if (
      currentParticipantIds.length !== participantIds.length
      || currentParticipantIds.some((playerId) => !participantIds.includes(playerId))
    ) {
      throw new Error('The tournament roster changed while groups were being prepared. Refresh and try again.')
    }

    const groupByPlayerId = new Map<string, TournamentGroup>()
    for (const group of input.groups) {
      for (const playerId of group.playerIds) {
        groupByPlayerId.set(playerId, group)
      }
      transaction.set(
        doc(groupsRef, group.id),
        {
          name: group.name,
          playerIds: [...group.playerIds],
        },
      )
    }
    for (const participantSnapshot of participantSnapshots) {
      const group = groupByPlayerId.get(participantSnapshot.id)
      if (!group) {
        throw new Error('Every tournament participant must be assigned to a group.')
      }
      transaction.update(participantSnapshot.ref, { groupId: group.id })
    }
    transaction.update(tournamentRef, {
      groupSetupComplete: true,
      groupCount: input.groups.length,
      qualifyingPlayersPerGroup: input.qualifyingPlayersPerGroup,
      groupAllocationMode: input.allocationMode,
      balancedGroups: input.balanced,
      groupSetupConfirmedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
  })
}

function getRosterRevision(value: unknown): number {
  if (value === undefined) return 0
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error('This tournament has an invalid roster revision.')
  }
  return value
}

function getRevision(value: unknown, name: string): number {
  if (value === undefined) return 0
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error(`This tournament has an invalid ${name} revision.`)
  }
  return value
}
