import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'
import { firestore } from '../firebase/firestore'
import type {
  GroupAllocationMode,
  KnockoutBracket,
  KnockoutBracketMatch,
  KnockoutBracketMatchStatus,
  KnockoutBracketRound,
  KnockoutBracketStatus,
  KnockoutEntrantSlot,
  KnockoutSeed,
  Match,
  MatchScore,
  MatchStage,
  MatchStatus,
  PlayerProfile,
  Standing,
  Tournament,
  TournamentAnnouncement,
  TournamentArchive,
  TournamentFormat,
  TournamentGroup,
  TournamentParticipant,
  TournamentParticipationRecord,
  TournamentStatus,
  QualificationCutoffTie,
  QualificationPlayoff,
} from '../types/domain'
import {
  getPlayerDirectory,
  getPlayerProfile,
  getPlayersByIds,
} from './playerService'
import { calculateGroupStandings } from '../utils/groupStandings'

const tournamentPageSize = 20
const playerMatchLimit = 1000

export interface TournamentPage {
  tournaments: Tournament[]
  cursor: QueryDocumentSnapshot<DocumentData> | null
  hasMore: boolean
}

export interface DashboardData {
  profile: PlayerProfile | null
  currentTournament: Tournament | null
  participantCount: number | null
  currentTournamentMatches: Match[]
  currentParticipants: TournamentParticipant[]
  currentGroups: TournamentGroup[]
  currentStandings: Standing[]
  tournamentWinner: PlayerProfile | null
  matches: Match[]
  playersById: ReadonlyMap<string, PlayerProfile>
  teamNamesById: ReadonlyMap<string, string>
  participations: TournamentParticipationRecord[]
  announcements: TournamentAnnouncement[]
}

function selectOverviewTournament(
  tournaments: readonly Tournament[],
): Tournament | null {
  const statusPriority: Record<TournamentStatus, number> = {
    'in-progress': 0,
    'team-selection': 1,
    registration: 2,
    upcoming: 3,
    completed: 4,
  }
  const activeTournaments = tournaments.filter(
    (tournament) => tournament.status !== 'completed',
  )
  if (activeTournaments.length > 0) {
    const currentYear = new Date().getFullYear()
    return activeTournaments.slice().sort((first, second) => {
      const priorityDifference =
        statusPriority[first.status] - statusPriority[second.status]
      if (priorityDifference !== 0) return priorityDifference

      const firstIsFuture = first.year >= currentYear
      const secondIsFuture = second.year >= currentYear
      if (firstIsFuture !== secondIsFuture) return firstIsFuture ? -1 : 1
      if (first.year !== second.year) {
        return firstIsFuture
          ? first.year - second.year
          : second.year - first.year
      }
      return (
        (second.createdAt?.getTime() ?? 0)
        - (first.createdAt?.getTime() ?? 0)
      )
    })[0] ?? null
  }

  return tournaments
    .filter((tournament) => tournament.status === 'completed')
    .slice()
    .sort(
      (first, second) =>
        second.year - first.year
        || (second.createdAt?.getTime() ?? 0)
        - (first.createdAt?.getTime() ?? 0),
    )[0] ?? null
}

export interface PlayerPageData {
  profile: PlayerProfile
  matches: Match[]
  participations: TournamentParticipationRecord[]
  playersById: ReadonlyMap<string, PlayerProfile>
  teamNamesById: ReadonlyMap<string, string>
  tournamentsById: ReadonlyMap<string, Tournament>
}

export interface RecordsData {
  players: PlayerProfile[]
  matches: Match[]
  participations: TournamentParticipationRecord[]
  tournaments: Tournament[]
}

function requireFirestore() {
  if (!firestore) {
    throw new Error('Firebase is not configured. Follow the setup instructions first.')
  }
  return firestore
}

function requireString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`A Firestore record is missing a valid ${fieldName}.`)
  }
  return value
}

function timestampToDate(value: unknown, fieldName: string): Date | null {
  if (value === null || value === undefined) return null
  if (
    typeof value !== 'object'
    || !('toDate' in value)
    || typeof value.toDate !== 'function'
  ) {
    throw new Error(`A Firestore record has an invalid ${fieldName} timestamp.`)
  }
  return value.toDate()
}

interface DataSnapshot {
  id: string
  data: () => DocumentData
}

function parseTournament(snapshot: DataSnapshot): Tournament {
  const data = snapshot.data()
  const name = requireString(data.name, 'tournament name')
  if (typeof data.year !== 'number' || !Number.isInteger(data.year)) {
    throw new Error(`Tournament "${snapshot.id}" is missing a valid year.`)
  }

  const formats: readonly TournamentFormat[] = [
    'group-stage',
    'round-robin',
    'knockout',
  ]
  const statuses: readonly TournamentStatus[] = [
    'upcoming',
    'registration',
    'team-selection',
    'in-progress',
    'completed',
  ]
  if (!formats.includes(data.format)) {
    throw new Error(`Tournament "${snapshot.id}" has an unsupported format.`)
  }
  if (!statuses.includes(data.status)) {
    throw new Error(`Tournament "${snapshot.id}" has an unsupported status.`)
  }

  const participantCount =
    typeof data.participantCount === 'number'
      && Number.isInteger(data.participantCount)
      && data.participantCount >= 0
      ? data.participantCount
      : undefined
  const winnerId =
    typeof data.winnerId === 'string' && data.winnerId.trim()
      ? data.winnerId
      : null
  const runnerUpId =
    typeof data.runnerUpId === 'string' && data.runnerUpId.trim()
      ? data.runnerUpId
      : null
  const currentStage =
    typeof data.currentStage === 'string' ? data.currentStage : null
  const groupSetupCompleteValue: unknown = data.groupSetupComplete
  if (
    groupSetupCompleteValue !== undefined
    && typeof groupSetupCompleteValue !== 'boolean'
  ) {
    throw new Error(`Tournament "${snapshot.id}" has an invalid group setup state.`)
  }
  const groupSetupComplete = groupSetupCompleteValue
  const groupCountValue: unknown = data.groupCount
  if (
    groupCountValue !== undefined
    && (typeof groupCountValue !== 'number'
      || !Number.isInteger(groupCountValue)
      || groupCountValue < 1)
  ) {
    throw new Error(`Tournament "${snapshot.id}" has an invalid group count.`)
  }
  const groupCount = groupCountValue
  const qualifiersValue: unknown = data.qualifyingPlayersPerGroup
  if (
    qualifiersValue !== undefined
    && qualifiersValue !== null
    && (typeof qualifiersValue !== 'number'
      || !Number.isInteger(qualifiersValue)
      || qualifiersValue < 1)
  ) {
    throw new Error(
      `Tournament "${snapshot.id}" has an invalid qualifier count.`,
    )
  }
  const qualifyingPlayersPerGroup = qualifiersValue
  const allocationModes: readonly GroupAllocationMode[] = [
    'random',
    'manual',
    'single',
  ]
  const allocationModeValue: unknown = data.groupAllocationMode
  const groupAllocationMode = allocationModes.find(
    (mode) => mode === allocationModeValue,
  )
  if (allocationModeValue !== undefined && !groupAllocationMode) {
    throw new Error(
      `Tournament "${snapshot.id}" has an unsupported group allocation mode.`,
    )
  }
  const balancedGroupsValue: unknown = data.balancedGroups
  if (
    balancedGroupsValue !== undefined
    && typeof balancedGroupsValue !== 'boolean'
  ) {
    throw new Error(`Tournament "${snapshot.id}" has invalid group balance data.`)
  }
  const balancedGroups = balancedGroupsValue
  const fixtureGenerationCompleteValue: unknown =
    data.fixtureGenerationComplete
  if (
    fixtureGenerationCompleteValue !== undefined
    && typeof fixtureGenerationCompleteValue !== 'boolean'
  ) {
    throw new Error(
      `Tournament "${snapshot.id}" has an invalid fixture generation state.`,
    )
  }
  const fixtureCountValue: unknown = data.fixtureCount
  if (
    fixtureCountValue !== undefined
    && (typeof fixtureCountValue !== 'number'
      || !Number.isInteger(fixtureCountValue)
      || fixtureCountValue < 1)
  ) {
    throw new Error(`Tournament "${snapshot.id}" has an invalid fixture count.`)
  }

  return {
    id: snapshot.id,
    name,
    year: data.year,
    ...(typeof data.description === 'string'
      ? { description: data.description }
      : {}),
    format: data.format,
    status: data.status,
    createdAt: timestampToDate(data.createdAt, 'createdAt'),
    ...(participantCount !== undefined ? { participantCount } : {}),
    winnerId,
    runnerUpId,
    currentStage,
    ...(groupSetupComplete !== undefined ? { groupSetupComplete } : {}),
    ...(groupCount !== undefined ? { groupCount } : {}),
    ...(qualifyingPlayersPerGroup !== undefined
      ? { qualifyingPlayersPerGroup }
      : {}),
    ...(groupAllocationMode !== undefined ? { groupAllocationMode } : {}),
    ...(balancedGroups !== undefined ? { balancedGroups } : {}),
    ...(fixtureGenerationCompleteValue !== undefined
      ? { fixtureGenerationComplete: fixtureGenerationCompleteValue }
      : {}),
    ...(fixtureCountValue !== undefined ? { fixtureCount: fixtureCountValue } : {}),
  }
}

function parseParticipant(
  tournamentId: string,
  playerId: string,
  data: DocumentData,
): TournamentParticipant {
  if (data.playerId !== undefined && data.playerId !== playerId) {
    throw new Error(`Tournament participant "${playerId}" has a mismatched player ID.`)
  }
  const allocatedTeamIds = Array.isArray(data.allocatedTeamIds)
    ? data.allocatedTeamIds.filter(
        (teamId: unknown): teamId is string => typeof teamId === 'string',
      )
    : []
  const placement =
    typeof data.placement === 'number'
      && Number.isInteger(data.placement)
      && data.placement > 0
      ? data.placement
      : null

  return {
    tournamentId,
    playerId,
    groupId: typeof data.groupId === 'string' ? data.groupId : null,
    allocatedTeamIds,
    selectedTeamId:
      typeof data.selectedTeamId === 'string' ? data.selectedTeamId : null,
    selectedTeamName:
      typeof data.selectedTeamName === 'string' && data.selectedTeamName.trim()
    ? data.selectedTeamName.trim()
    : null,
    placement,
  }
}

export function parseMatch(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): Match {
  const data = snapshot.data()
  const statuses: readonly MatchStatus[] = [
    'scheduled',
    'in-progress',
    'completed',
    'postponed',
  ]
  const stages: readonly MatchStage[] = [
    'group',
    'qualification-playoff',
    'round-of-1024',
    'round-of-512',
    'round-of-256',
    'round-of-128',
    'round-of-64',
    'round-of-32',
    'round-of-16',
    'quarter-final',
    'semi-final',
    'third-place',
    'final',
  ]
  if (!statuses.includes(data.status)) {
    throw new Error(`Match "${snapshot.id}" has an unsupported status.`)
  }
  if (!stages.includes(data.stage)) {
    throw new Error(`Match "${snapshot.id}" has an unsupported stage.`)
  }
  if (
    data.roundNumber !== undefined
    && (!Number.isInteger(data.roundNumber) || data.roundNumber < 1)
  ) {
    throw new Error(`Match "${snapshot.id}" has an invalid round number.`)
  }
  for (const fieldName of ['bracketRound', 'bracketMatchIndex'] as const) {
    if (
      data[fieldName] !== undefined
      && (!Number.isInteger(data[fieldName]) || data[fieldName] < 0)
    ) {
      throw new Error(`Match "${snapshot.id}" has an invalid ${fieldName}.`)
    }
  }

  let score: MatchScore | null = null
  if (data.score !== null && data.score !== undefined) {
    if (
      typeof data.score !== 'object'
      || !Number.isInteger(data.score.home)
      || !Number.isInteger(data.score.away)
      || data.score.home < 0
      || data.score.away < 0
    ) {
      throw new Error(`Match "${snapshot.id}" has an invalid score.`)
    }
    score = { home: data.score.home, away: data.score.away }
  }
  let penaltyScore: MatchScore | null = null
  if (data.penaltyScore !== null && data.penaltyScore !== undefined) {
    if (
      typeof data.penaltyScore !== 'object'
      || !Number.isInteger(data.penaltyScore.home)
      || !Number.isInteger(data.penaltyScore.away)
      || data.penaltyScore.home < 0
      || data.penaltyScore.away < 0
    ) {
      throw new Error(`Match "${snapshot.id}" has an invalid penalty score.`)
    }
    penaltyScore = {
      home: data.penaltyScore.home,
      away: data.penaltyScore.away,
    }
  }

  return {
    id: snapshot.id,
    tournamentId: requireString(data.tournamentId, 'match tournament ID'),
    groupId: typeof data.groupId === 'string' ? data.groupId : null,
    stage: data.stage,
    homePlayerId: requireString(data.homePlayerId, 'home player ID'),
    awayPlayerId: requireString(data.awayPlayerId, 'away player ID'),
    homeTeamId: typeof data.homeTeamId === 'string' ? data.homeTeamId : null,
    awayTeamId: typeof data.awayTeamId === 'string' ? data.awayTeamId : null,
    score,
    penaltyScore,
    status: data.status,
    scheduledAt: timestampToDate(data.scheduledAt, 'scheduledAt'),
    updatedAt: timestampToDate(data.updatedAt, 'updatedAt'),
    ...(data.roundNumber !== undefined
      ? { roundNumber: data.roundNumber }
      : {}),
    ...(data.bracketRound !== undefined
      ? { bracketRound: data.bracketRound }
      : {}),
    ...(data.bracketMatchIndex !== undefined
      ? { bracketMatchIndex: data.bracketMatchIndex }
      : {}),
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function parseBracketSlot(value: unknown): KnockoutEntrantSlot {
  if (
    !isRecord(value)
    || typeof value.resolved !== 'boolean'
    || (value.playerId !== null && typeof value.playerId !== 'string')
    || (value.teamId !== null && typeof value.teamId !== 'string')
  ) {
    throw new Error('The saved knockout bracket contains an invalid player slot.')
  }
  return {
    playerId: value.playerId,
    teamId: value.teamId,
    resolved: value.resolved,
  }
}

function parseKnockoutSeed(value: unknown): KnockoutSeed {
  if (
    !isRecord(value)
    || typeof value.playerId !== 'string'
    || (value.teamId !== null && typeof value.teamId !== 'string')
    || typeof value.groupId !== 'string'
    || typeof value.groupName !== 'string'
    || typeof value.groupPosition !== 'number'
    || !Number.isInteger(value.groupPosition)
    || typeof value.points !== 'number'
    || typeof value.goalDifference !== 'number'
    || typeof value.goalsFor !== 'number'
  ) {
    throw new Error('The saved knockout bracket contains invalid qualification data.')
  }
  return {
    playerId: value.playerId,
    teamId: value.teamId,
    groupId: value.groupId,
    groupName: value.groupName,
    groupPosition: value.groupPosition,
    points: value.points,
    goalDifference: value.goalDifference,
    goalsFor: value.goalsFor,
  }
}

export function parseKnockoutBracket(
  value: unknown,
  tournamentId: string,
): KnockoutBracket {
  const statuses: readonly KnockoutBracketStatus[] = [
    'awaiting-admin-resolution',
    'awaiting-playoffs',
    'in-progress',
    'completed',
  ]
  const matchStatuses: readonly KnockoutBracketMatchStatus[] = [
    'pending',
    'ready',
    'scheduled',
    'completed',
    'bye',
    'empty',
  ]
  const stages: readonly MatchStage[] = [
    'group',
    'qualification-playoff',
    'round-of-1024',
    'round-of-512',
    'round-of-256',
    'round-of-128',
    'round-of-64',
    'round-of-32',
    'round-of-16',
    'quarter-final',
    'semi-final',
    'third-place',
    'final',
  ]
  if (
    !isRecord(value)
    || value.tournamentId !== tournamentId
    || !statuses.includes(value.status as KnockoutBracketStatus)
    || !Array.isArray(value.cutoffTies)
    || !Array.isArray(value.qualificationPlayoffs)
    || !Array.isArray(value.qualificationPool)
    || !Array.isArray(value.rounds)
  ) {
    throw new Error('The saved knockout bracket is invalid.')
  }

  const cutoffTies = value.cutoffTies.map((item): QualificationCutoffTie => {
    if (
      !isRecord(item)
      || typeof item.groupId !== 'string'
      || typeof item.groupName !== 'string'
      || typeof item.position !== 'number'
      || !Number.isInteger(item.position)
      || typeof item.requiredAdvancers !== 'number'
      || !Number.isInteger(item.requiredAdvancers)
      || !Array.isArray(item.candidatePlayerIds)
      || !item.candidatePlayerIds.every((id) => typeof id === 'string')
      || (
        item.selectedPlayerIds !== null
        && (!Array.isArray(item.selectedPlayerIds)
          || !item.selectedPlayerIds.every((id) => typeof id === 'string'))
      )
      || (item.playoffMatchId !== null && typeof item.playoffMatchId !== 'string')
    ) {
      throw new Error('The saved knockout bracket contains an invalid cutoff tie.')
    }
    return {
      groupId: item.groupId,
      groupName: item.groupName,
      position: item.position,
      requiredAdvancers: item.requiredAdvancers,
      candidatePlayerIds: item.candidatePlayerIds,
      selectedPlayerIds: item.selectedPlayerIds,
      playoffMatchId: item.playoffMatchId,
    }
  })

  const qualificationPlayoffs = value.qualificationPlayoffs.map(
    (item): QualificationPlayoff => {
      if (
        !isRecord(item)
        || typeof item.groupId !== 'string'
        || typeof item.matchId !== 'string'
        || typeof item.homePlayerId !== 'string'
        || typeof item.awayPlayerId !== 'string'
        || (item.winnerId !== null && typeof item.winnerId !== 'string')
      ) {
        throw new Error('The saved knockout bracket contains an invalid playoff.')
      }
      return {
        groupId: item.groupId,
        matchId: item.matchId,
        homePlayerId: item.homePlayerId,
        awayPlayerId: item.awayPlayerId,
        winnerId: item.winnerId,
      }
    },
  )

  const rounds = value.rounds.map((item): KnockoutBracketRound => {
    if (
      !isRecord(item)
      || typeof item.round !== 'number'
      || !Number.isInteger(item.round)
      || !stages.includes(item.stage as MatchStage)
      || !Array.isArray(item.matches)
    ) {
      throw new Error('The saved knockout bracket contains an invalid round.')
    }
    const matches = item.matches.map((entry): KnockoutBracketMatch => {
      if (
        !isRecord(entry)
        || typeof entry.id !== 'string'
        || typeof entry.round !== 'number'
        || !Number.isInteger(entry.round)
        || typeof entry.position !== 'number'
        || !Number.isInteger(entry.position)
        || !stages.includes(entry.stage as MatchStage)
        || (entry.matchId !== null && typeof entry.matchId !== 'string')
        || (entry.winnerId !== null && typeof entry.winnerId !== 'string')
        || !matchStatuses.includes(entry.status as KnockoutBracketMatchStatus)
        || (entry.nextMatchId !== null && typeof entry.nextMatchId !== 'string')
        || (
          entry.nextSlot !== null
          && entry.nextSlot !== 'home'
          && entry.nextSlot !== 'away'
        )
      ) {
        throw new Error('The saved knockout bracket contains an invalid fixture.')
      }
      return {
        id: entry.id,
        round: entry.round,
        position: entry.position,
        stage: entry.stage as MatchStage,
        home: parseBracketSlot(entry.home),
        away: parseBracketSlot(entry.away),
        matchId: entry.matchId,
        winnerId: entry.winnerId,
        status: entry.status as KnockoutBracketMatchStatus,
        nextMatchId: entry.nextMatchId,
        nextSlot: entry.nextSlot,
      }
    })
    return {
      round: item.round,
      stage: item.stage as MatchStage,
      matches,
    }
  })

  return {
    tournamentId,
    status: value.status as KnockoutBracketStatus,
    cutoffTies,
    qualificationPlayoffs,
    qualificationPool: value.qualificationPool.map(parseKnockoutSeed),
    rounds,
  }
}

function parseGroup(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): TournamentGroup {
  const data = snapshot.data()
  return {
    id: snapshot.id,
    name:
      typeof data.name === 'string' && data.name.trim()
        ? data.name
        : `Group ${snapshot.id}`,
    playerIds: Array.isArray(data.playerIds)
      ? data.playerIds.filter(
          (playerId: unknown): playerId is string =>
            typeof playerId === 'string',
        )
      : [],
  }
}

function parseStanding(
  snapshot: QueryDocumentSnapshot<DocumentData>,
): Standing {
  const data = snapshot.data()
  const numericFields = [
    'played',
    'wins',
    'draws',
    'losses',
    'goalsFor',
    'goalsAgainst',
    'points',
  ] as const
  for (const field of numericFields) {
    if (!Number.isInteger(data[field]) || data[field] < 0) {
      throw new Error(`Standing "${snapshot.id}" has an invalid ${field} value.`)
    }
  }

  return {
    playerId:
      typeof data.playerId === 'string' ? data.playerId : snapshot.id,
    groupId: typeof data.groupId === 'string' ? data.groupId : null,
    position:
      typeof data.position === 'number'
        && Number.isInteger(data.position)
        && data.position > 0
        ? data.position
        : null,
    played: data.played,
    wins: data.wins,
    draws: data.draws,
    losses: data.losses,
    goalsFor: data.goalsFor,
    goalsAgainst: data.goalsAgainst,
    goalDifference:
      Number.isInteger(data.goalDifference)
        ? data.goalDifference
        : data.goalsFor - data.goalsAgainst,
    points: data.points,
    ...(data.updatedAt !== undefined
      ? { updatedAt: timestampToDate(data.updatedAt, 'standing updatedAt') }
      : {}),
  }
}

function getTournamentStandings(
  format: TournamentFormat,
  groups: readonly TournamentGroup[],
  matches: readonly Match[],
  savedStandings: readonly Standing[],
): Standing[] {
  if (format === 'group-stage' || format === 'round-robin') {
    return groups.length > 0 ? calculateGroupStandings(groups, matches) : []
  }
  return savedStandings.slice()
}

async function getSavedStandings(
  tournamentId: string,
  format: TournamentFormat,
): Promise<Standing[]> {
  if (format === 'group-stage' || format === 'round-robin') return []
  const snapshots = await getDocs(
    query(
      collection(
        requireFirestore(),
        'tournaments',
        tournamentId,
        'standings',
      ),
      limit(100),
    ),
  )
  return snapshots.docs.map(parseStanding)
}

async function getAllTournaments(): Promise<Tournament[]> {
  const tournamentsQuery = query(
    collection(requireFirestore(), 'tournaments'),
    orderBy('year', 'desc'),
  )
  const snapshots = await getDocs(tournamentsQuery)
  return snapshots.docs.map(parseTournament)
}

async function getPlayerParticipations(
  playerId: string,
  tournaments: readonly Tournament[],
): Promise<TournamentParticipationRecord[]> {
  const database = requireFirestore()
  const snapshots = await Promise.all(
    tournaments.map((tournament) =>
      getDoc(doc(database, 'tournaments', tournament.id, 'participants', playerId)),
    ),
  )

  return snapshots.flatMap((snapshot, index) => {
    if (!snapshot.exists()) return []
    const tournament = tournaments[index]
    if (!tournament) return []
    return [{
      ...parseParticipant(tournament.id, playerId, snapshot.data()),
      tournament,
    }]
  })
}

export async function getPlayerMatches(playerId: string): Promise<Match[]> {
  const database = requireFirestore()
  const [home, away] = await Promise.all([
    getDocs(
      query(
        collection(database, 'matches'),
        where('homePlayerId', '==', playerId),
        limit(playerMatchLimit),
      ),
    ),
    getDocs(
      query(
        collection(database, 'matches'),
        where('awayPlayerId', '==', playerId),
        limit(playerMatchLimit),
      ),
    ),
  ])
  const matchesById = new Map<string, Match>()
  for (const snapshot of [...home.docs, ...away.docs]) {
    matchesById.set(snapshot.id, parseMatch(snapshot))
  }
  return [...matchesById.values()]
}

export async function getDashboardData(
  playerId: string,
): Promise<DashboardData> {
  const [profile, tournaments, matches, announcements] = await Promise.all([
    getPlayerProfile(playerId),
    getAllTournaments(),
    getPlayerMatches(playerId),
    getRecentAnnouncements(),
  ])
  const participations = await getPlayerParticipations(playerId, tournaments)
  const currentTournament = selectOverviewTournament(tournaments)
  let currentTournamentMatches: Match[] = []
  let currentParticipants: TournamentParticipant[] = []
  let currentGroups: TournamentGroup[] = []
  let currentStandings: Standing[] = []
  if (currentTournament) {
    const database = requireFirestore()
    const [
      participantSnapshots,
      groupSnapshots,
      matchSnapshots,
      savedStandings,
    ] =
      await Promise.all([
        getDocs(
          collection(
            database,
            'tournaments',
            currentTournament.id,
            'participants',
          ),
        ),
        getDocs(
          collection(database, 'tournaments', currentTournament.id, 'groups'),
        ),
        getDocs(
          query(
            collection(database, 'matches'),
            where('tournamentId', '==', currentTournament.id),
          ),
        ),
        getSavedStandings(currentTournament.id, currentTournament.format),
      ])
    currentParticipants = participantSnapshots.docs.map((snapshot) =>
      parseParticipant(currentTournament.id, snapshot.id, snapshot.data()),
    )
    currentGroups = groupSnapshots.docs.map(parseGroup)
    currentTournamentMatches = matchSnapshots.docs.map(parseMatch)
    currentStandings = getTournamentStandings(
      currentTournament.format,
      currentGroups,
      currentTournamentMatches,
      savedStandings,
    )
  }
  const winnerId =
    currentTournament?.winnerId
    ?? currentParticipants.find((participant) => participant.placement === 1)?.playerId
    ?? null
  const playerIds = [
    playerId,
    ...matches.flatMap((match) => [match.homePlayerId, match.awayPlayerId]),
    ...currentTournamentMatches.flatMap((match) => [
      match.homePlayerId,
      match.awayPlayerId,
    ]),
    ...currentParticipants.map((participant) => participant.playerId),
    ...(winnerId ? [winnerId] : []),
  ]
  const teamIds = [
    ...matches.flatMap((match) =>
      [match.homeTeamId, match.awayTeamId].filter(
        (teamId): teamId is string => teamId !== null,
      ),
    ),
    ...currentTournamentMatches.flatMap((match) =>
      [match.homeTeamId, match.awayTeamId].filter(
        (teamId): teamId is string => teamId !== null,
      ),
    ),
    ...currentParticipants.flatMap((participant) =>
      participant.selectedTeamId ? [participant.selectedTeamId] : [],
    ),
  ]
  const [playersById, teamNamesById] = await Promise.all([
    getPlayersByIds(playerIds),
    getTeamNamesByIds(teamIds),
  ])

  return {
    profile,
    currentTournament,
    participantCount: currentTournament ? currentParticipants.length : null,
    currentTournamentMatches,
    currentParticipants,
    currentGroups,
    currentStandings,
    tournamentWinner: winnerId ? playersById.get(winnerId) ?? null : null,
    matches,
    playersById,
    teamNamesById,
    participations,
    announcements,
  }
}

export async function getPlayerPageData(
  playerId: string,
): Promise<PlayerPageData | null> {
  const [profile, matches, tournaments, directory] = await Promise.all([
    getPlayerProfile(playerId),
    getPlayerMatches(playerId),
    getAllTournaments(),
    getPlayerDirectory(),
  ])
  if (!profile) return null

  const participations = await getPlayerParticipations(playerId, tournaments)
  const involvedPlayerIds = [
    playerId,
    ...matches.flatMap((match) => [
      match.homePlayerId,
      match.awayPlayerId,
    ]),
  ]
  const playersById = new Map(directory.map((player) => [player.id, player]))
  const [additionalPlayers, teamNamesById] = await Promise.all([
    getPlayersByIds(involvedPlayerIds),
    getTeamNamesByIds(
      matches.flatMap((match) =>
        [match.homeTeamId, match.awayTeamId].filter(
          (teamId): teamId is string => teamId !== null,
        ),
      ),
    ),
  ])
  for (const [id, player] of additionalPlayers) playersById.set(id, player)

  return {
    profile,
    matches,
    participations,
    playersById,
    teamNamesById,
    tournamentsById: new Map(tournaments.map((tournament) => [tournament.id, tournament])),
  }
}

export async function getPlayerDirectoryData(): Promise<PlayerProfile[]> {
  return getPlayerDirectory()
}

export async function getRecordsData(): Promise<RecordsData> {
  const database = requireFirestore()
  const [players, tournaments, matchSnapshots] = await Promise.all([
    getPlayerDirectory(),
    getAllTournaments(),
    getDocs(
      query(
        collection(database, 'matches'),
        where('status', '==', 'completed'),
      ),
    ),
  ])
  const participantSnapshots = await Promise.all(
    tournaments.map((tournament) =>
      getDocs(
        collection(
          database,
          'tournaments',
          tournament.id,
          'participants',
        ),
      ),
    ),
  )
  const participations: TournamentParticipationRecord[] = []
  for (const [index, snapshot] of participantSnapshots.entries()) {
    const tournament = tournaments[index]
    if (!tournament) continue
    for (const participant of snapshot.docs) {
      participations.push({
        ...parseParticipant(
          tournament.id,
          participant.id,
          participant.data(),
        ),
        tournament,
      })
    }
  }

  return {
    players,
    matches: matchSnapshots.docs.map(parseMatch),
    participations,
    tournaments,
  }
}

export async function getTournamentPage(
  cursor: QueryDocumentSnapshot<DocumentData> | null,
): Promise<TournamentPage> {
  const constraints = [
    orderBy('year', 'desc'),
    ...(cursor ? [startAfter(cursor)] : []),
    limit(tournamentPageSize),
  ]
  const snapshots = await getDocs(
    query(collection(requireFirestore(), 'tournaments'), ...constraints),
  )
  const lastSnapshot = snapshots.docs.at(-1) ?? null

  return {
    tournaments: snapshots.docs.map(parseTournament),
    cursor: lastSnapshot,
    hasMore: snapshots.size === tournamentPageSize,
  }
}

export async function getTournamentArchive(
  tournamentId: string,
): Promise<TournamentArchive | null> {
  const database = requireFirestore()
  const tournamentSnapshot = await getDoc(
    doc(database, 'tournaments', tournamentId),
  )
  if (!tournamentSnapshot.exists()) return null
  const tournament = parseTournament(tournamentSnapshot)

  const [
    participantSnapshots,
    groupSnapshots,
    matchSnapshots,
    savedStandings,
    bracketSnapshot,
  ] =
    await Promise.all([
      getDocs(
        collection(database, 'tournaments', tournamentId, 'participants'),
      ),
      getDocs(
        collection(database, 'tournaments', tournamentId, 'groups'),
      ),
      getDocs(
        query(
          collection(database, 'matches'),
          where('tournamentId', '==', tournamentId),
        ),
      ),
      getSavedStandings(tournamentId, tournament.format),
      getDoc(doc(database, 'tournaments', tournamentId, 'knockoutBrackets', 'current')),
    ])

  const participants = participantSnapshots.docs.map((snapshot) =>
    parseParticipant(tournamentId, snapshot.id, snapshot.data()),
  )
  const groups = groupSnapshots.docs.map(parseGroup)
  const matches = matchSnapshots.docs.map(parseMatch)
  const standings = getTournamentStandings(
    tournament.format,
    groups,
    matches,
    savedStandings,
  )
  const knockoutBracket = bracketSnapshot.exists()
    ? parseKnockoutBracket(bracketSnapshot.data(), tournamentId)
    : null
  const playerIds = [
    ...participants.map((participant) => participant.playerId),
    ...(tournament.winnerId ? [tournament.winnerId] : []),
    ...(tournament.runnerUpId ? [tournament.runnerUpId] : []),
    ...matches.flatMap((match) => [match.homePlayerId, match.awayPlayerId]),
  ]
  const teamIds = [
    ...participants.flatMap((participant) => participant.allocatedTeamIds),
    ...participants.flatMap((participant) =>
      participant.selectedTeamId ? [participant.selectedTeamId] : [],
    ),
    ...matches.flatMap((match) =>
      [match.homeTeamId, match.awayTeamId].filter(
        (teamId): teamId is string => teamId !== null,
      ),
    ),
    ...(knockoutBracket?.qualificationPool.flatMap((seed) =>
      seed.teamId ? [seed.teamId] : [],
    ) ?? []),
  ]
  const [playersById, teamData] = await Promise.all([
    getPlayersByIds(playerIds),
    getTeamDataByIds(teamIds),
  ])

  return {
    tournament,
    participants,
    groups,
    matches,
    standings,
    knockoutBracket,
    playersById,
    teamNamesById: teamData.teamNamesById,
    teamBadgePathsById: teamData.teamBadgePathsById,
  }
}

export async function getTournamentWinners(
  tournaments: readonly Tournament[],
): Promise<Map<string, PlayerProfile>> {
  const winnerIdsByTournament = new Map<string, string>()
  for (const tournament of tournaments) {
    if (tournament.winnerId) {
      winnerIdsByTournament.set(tournament.id, tournament.winnerId)
    }
  }
  const missingWinnerTournaments = tournaments.filter(
    (tournament) => !tournament.winnerId,
  )
  const participantSnapshots = await Promise.all(
    missingWinnerTournaments.map((tournament) =>
      getDocs(
        query(
          collection(
            requireFirestore(),
            'tournaments',
            tournament.id,
            'participants',
          ),
          limit(100),
        ),
      ),
    ),
  )
  for (const [index, snapshot] of participantSnapshots.entries()) {
    const winner = snapshot.docs.find(
      (participant) => participant.data().placement === 1,
    )
    const tournament = missingWinnerTournaments[index]
    if (winner && tournament) winnerIdsByTournament.set(tournament.id, winner.id)
  }
  const profilesById = await getPlayersByIds([...winnerIdsByTournament.values()])
  return new Map(
    [...winnerIdsByTournament].flatMap(([tournamentId, playerId]) => {
      const profile = profilesById.get(playerId)
      return profile ? [[tournamentId, profile] as const] : []
    }),
  )
}

export async function getTeamNamesByIds(
  teamIds: readonly string[],
): Promise<Map<string, string>> {
  return (await getTeamDataByIds(teamIds)).teamNamesById
}

async function getTeamDataByIds(
  teamIds: readonly string[],
): Promise<{
  teamNamesById: Map<string, string>
  teamBadgePathsById: Map<string, string>
}> {
  const uniqueIds = [...new Set(teamIds)].filter(Boolean)
  const teamNamesById = new Map<string, string>()
  const teamBadgePathsById = new Map<string, string>()
  const database = requireFirestore()

  for (let index = 0; index < uniqueIds.length; index += 30) {
    const batch = uniqueIds.slice(index, index + 30)
    const teamsQuery = query(
      collection(database, 'teams'),
      where(documentId(), 'in', batch),
    )
    const snapshots = await getDocs(teamsQuery)
    for (const snapshot of snapshots.docs) {
      const data = snapshot.data()
      const teamName = data.name
      teamNamesById.set(
        snapshot.id,
        typeof teamName === 'string' ? teamName : 'Team details unavailable',
      )
      if (data.badgePath !== undefined && data.badgePath !== null) {
        if (typeof data.badgePath !== 'string' || !data.badgePath.trim()) {
          throw new Error(`Team "${snapshot.id}" has an invalid badge path.`)
        }
        teamBadgePathsById.set(snapshot.id, data.badgePath)
      }
    }
  }

  return { teamNamesById, teamBadgePathsById }
}

async function getRecentAnnouncements(): Promise<TournamentAnnouncement[]> {
  const announcementsQuery = query(
    collection(requireFirestore(), 'announcements'),
    orderBy('createdAt', 'desc'),
    limit(3),
  )
  const snapshots = await getDocs(announcementsQuery)
  return snapshots.docs.map((snapshot) => {
    const data = snapshot.data()
    const createdAt = timestampToDate(data.createdAt, 'announcement createdAt')
    if (!createdAt) {
      throw new Error(`Announcement "${snapshot.id}" is missing its createdAt date.`)
    }
    return {
      id: snapshot.id,
      title: requireString(data.title, 'announcement title'),
      body: requireString(data.body, 'announcement body'),
      createdAt,
      tournamentId:
        typeof data.tournamentId === 'string' ? data.tournamentId : null,
    }
  })
}
