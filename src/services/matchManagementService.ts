import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  where,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
} from 'firebase/firestore'
import { firestore } from '../firebase/firestore'
import type {
  KnockoutBracket,
  MatchScore,
  MatchStage,
  MatchStatus,
  TournamentGroup,
} from '../types/domain'
import { calculateGroupStandings } from '../utils/groupStandings'
import {
  createKnockoutBracket,
  createQualificationPool,
  getQualificationCutoffTies,
  getReadyKnockoutMatches,
  applyKnockoutMatchWinner,
  selectKnockoutSeeds,
} from '../utils/knockoutBracket'
import { getMatchWinnerId } from '../utils/matchResult'
import { validateTournamentGroups } from '../utils/tournamentGroups'
import {
  generateRoundRobinFixtures,
  getRoundRobinFixtureDocumentId,
  getRoundRobinFixtureKey,
  type GeneratedGroupFixture,
} from '../utils/tournamentFixtures'
import { parseKnockoutBracket, parseMatch } from './competitionReadService'

const matchStages: readonly MatchStage[] = [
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
const editableMatchStatuses: readonly MatchStatus[] = [
  'scheduled',
  'in-progress',
  'postponed',
]

function requireFirestore() {
  if (!firestore) {
    throw new Error('Firebase is not configured. Follow the setup instructions first.')
  }
  return firestore
}

function validatePlayers(homePlayerId: string, awayPlayerId: string) {
  if (!homePlayerId || !awayPlayerId) {
    throw new Error('Choose both players for this fixture.')
  }
  if (homePlayerId === awayPlayerId) {
    throw new Error('A player cannot be scheduled against themselves.')
  }
}

function validateScore(score: MatchScore) {
  if (!isValidScore(score)) {
    throw new Error('Enter whole-number scores from 0 to 99.')
  }
}

function isValidScore(value: unknown): value is MatchScore {
  if (
    typeof value !== 'object'
    || value === null
    || !('home' in value)
    || !('away' in value)
  ) {
    return false
  }
  const { home, away } = value
  const validGoals = (goals: unknown) =>
    typeof goals === 'number'
    && Number.isInteger(goals)
    && goals >= 0
    && goals <= 99
  return validGoals(home) && validGoals(away)
}

function getOptionalPenaltyScore(value: unknown): MatchScore | null {
  if (value === null || value === undefined) return null
  if (!isValidScore(value)) {
    throw new Error('A saved penalty shootout score is invalid.')
  }
  return value
}

function getMatchRevision(value: unknown): number {
  if (value === undefined) return 0
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new Error('This tournament has an invalid fixture revision.')
  }
  return value
}

function getKnockoutBracketRef(tournamentId: string) {
  const database = requireFirestore()
  return doc(
    database,
    'tournaments',
    tournamentId,
    'knockoutBrackets',
    'current',
  )
}

function getKnockoutMatchDocumentId(
  tournamentId: string,
  round: number,
  position: number,
): string {
  return `kb_${encodeURIComponent(tournamentId)}_r${round}_m${position}`
}

function getQualificationPlayoffDocumentId(
  tournamentId: string,
  groupId: string,
): string {
  return `qp_${encodeURIComponent(tournamentId)}_${encodeURIComponent(groupId)}`
}

function assertProgressionWriteCount(writeCount: number): void {
  if (writeCount > 500) {
    throw new Error(
      'This qualification step exceeds Firestore’s 500-write transaction limit. Reduce the number of fixtures created in this step.',
    )
  }
}

function scheduleReadyBracketFixtures(bracket: KnockoutBracket): {
  bracket: KnockoutBracket
  fixtures: Array<{ id: string; data: DocumentData }>
} {
  const readyMatches = getReadyKnockoutMatches(bracket)
  const fixtureIds = new Map<string, string>()
  const fixtures = readyMatches.map((match) => {
    if (!match.home.playerId || !match.away.playerId) {
      throw new Error('A ready knockout fixture is missing a player.')
    }
    const id = getKnockoutMatchDocumentId(
      bracket.tournamentId,
      match.round,
      match.position,
    )
    fixtureIds.set(match.id, id)
    return {
      id,
      data: {
        tournamentId: bracket.tournamentId,
        groupId: null,
        stage: match.stage,
        homePlayerId: match.home.playerId,
        awayPlayerId: match.away.playerId,
        homeTeamId: match.home.teamId,
        awayTeamId: match.away.teamId,
        score: null,
        penaltyScore: null,
        status: 'scheduled',
        scheduledAt: null,
        updatedAt: serverTimestamp(),
        bracketRound: match.round,
        bracketMatchIndex: match.position,
      },
    }
  })

  const rounds = bracket.rounds.map((round) => ({
    ...round,
    matches: round.matches.map((match) => {
      const matchId = fixtureIds.get(match.id)
      return matchId
        ? { ...match, status: 'scheduled' as const, matchId }
        : match
    }),
  }))
  return { bracket: { ...bracket, rounds }, fixtures }
}

function validateCompleteGroupSchedule(
  groups: readonly TournamentGroup[],
  matchSnapshots: readonly DocumentSnapshot<DocumentData>[],
): ReturnType<typeof generateRoundRobinFixtures>['fixtures'] {
  const schedule = generateRoundRobinFixtures(groups)
  if (matchSnapshots.length !== schedule.fixtures.length) {
    throw new Error(
      'Every generated group fixture must be completed before qualification can begin.',
    )
  }
  const expectedFixtures = new Map(
    schedule.fixtures.map((fixture) => [
      `${getRoundRobinFixtureKey(fixture)}\u0000${fixture.roundNumber}`,
      fixture,
    ]),
  )
  const seenFixtures = new Set<string>()
  for (const snapshot of matchSnapshots) {
    if (!snapshot.exists()) {
      throw new Error('A group fixture disappeared. Refresh and try again.')
    }
    const data = snapshot.data()
    if (
      data.stage !== 'group'
      || typeof data.groupId !== 'string'
      || typeof data.homePlayerId !== 'string'
      || typeof data.awayPlayerId !== 'string'
      || !Number.isInteger(data.roundNumber)
      || data.status !== 'completed'
      || !isValidScore(data.score)
    ) {
      throw new Error(
        'Every group fixture must be completed with a valid score before qualification can begin.',
      )
    }
    const fixture: GeneratedGroupFixture = {
      groupId: data.groupId,
      homePlayerId: data.homePlayerId,
      awayPlayerId: data.awayPlayerId,
      roundNumber: data.roundNumber,
    }
    const fixtureKey = `${getRoundRobinFixtureKey(fixture)}\u0000${fixture.roundNumber}`
    if (!expectedFixtures.has(fixtureKey) || seenFixtures.has(fixtureKey)) {
      throw new Error(
        'The saved group fixtures do not match the confirmed schedule.',
      )
    }
    seenFixtures.add(fixtureKey)
  }
  if (seenFixtures.size !== expectedFixtures.size) {
    throw new Error(
      'The saved group fixtures do not match the confirmed schedule.',
    )
  }
  return schedule.fixtures
}

export async function scheduleTournamentMatch(input: {
  tournamentId: string
  homePlayerId: string
  awayPlayerId: string
  stage: MatchStage
  scheduledAt: Date | null
}): Promise<string> {
  validatePlayers(input.homePlayerId, input.awayPlayerId)
  if (!matchStages.includes(input.stage)) {
    throw new Error('Choose a supported match stage.')
  }
  if (input.scheduledAt && Number.isNaN(input.scheduledAt.getTime())) {
    throw new Error('Enter a valid match date and time.')
  }

  const database = requireFirestore()
  const tournamentRef = doc(database, 'tournaments', input.tournamentId)
  const homeParticipantRef = doc(
    database,
    'tournaments',
    input.tournamentId,
    'participants',
    input.homePlayerId,
  )
  const awayParticipantRef = doc(
    database,
    'tournaments',
    input.tournamentId,
    'participants',
    input.awayPlayerId,
  )
  const matchRef = doc(collection(database, 'matches'))

  await runTransaction(database, async (transaction) => {
    const [tournament, homeParticipant, awayParticipant] = await Promise.all([
      transaction.get(tournamentRef),
      transaction.get(homeParticipantRef),
      transaction.get(awayParticipantRef),
    ])
    if (!tournament.exists()) throw new Error('This tournament no longer exists.')
    if (tournament.data().status === 'completed') {
      throw new Error('Completed tournaments cannot accept new fixtures.')
    }
    const tournamentFormat = tournament.data().format
    if (['group-stage', 'round-robin'].includes(tournamentFormat)) {
      throw new Error(
        'Use the confirmed groups to generate group-format fixtures automatically.',
      )
    }
    if (tournamentFormat === 'knockout' && input.stage === 'group') {
      throw new Error('Knockout fixtures must use a knockout match stage.')
    }
    if (!homeParticipant.exists() || !awayParticipant.exists()) {
      throw new Error('Both players must be on this tournament roster.')
    }

    transaction.set(matchRef, {
      tournamentId: input.tournamentId,
      groupId: null,
      stage: input.stage,
      homePlayerId: input.homePlayerId,
      awayPlayerId: input.awayPlayerId,
      homeTeamId: null,
      awayTeamId: null,
      score: null,
      status: 'scheduled',
      scheduledAt: input.scheduledAt
        ? Timestamp.fromDate(input.scheduledAt)
        : null,
      updatedAt: serverTimestamp(),
    })
    transaction.update(tournamentRef, {
      matchRevision: increment(1),
      updatedAt: serverTimestamp(),
    })
  })

  return matchRef.id
}

function parseFixtureGroups(
  snapshots: readonly DocumentSnapshot<DocumentData>[],
): TournamentGroup[] {
  return snapshots.map((snapshot) => {
    if (!snapshot.exists()) {
      throw new Error('A saved tournament group no longer exists.')
    }
    const data = snapshot.data()
    if (typeof data.name !== 'string' || !Array.isArray(data.playerIds)) {
      throw new Error(`Group "${snapshot.id}" has invalid fixture data.`)
    }

    const playerIds: string[] = []
    for (const playerId of data.playerIds) {
      if (typeof playerId !== 'string') {
        throw new Error(`Group "${snapshot.id}" has an invalid participant ID.`)
      }
      playerIds.push(playerId)
    }

    return {
      id: snapshot.id,
      name: data.name,
      playerIds,
    }
  })
}

function assertFixtureGroupAssignments(
  tournamentData: DocumentData,
  participantSnapshots: readonly DocumentSnapshot<DocumentData>[],
  groups: readonly TournamentGroup[],
): void {
  const balancedGroups: unknown = tournamentData.balancedGroups
  if (balancedGroups !== undefined && typeof balancedGroups !== 'boolean') {
    throw new Error('The saved group balance setting is invalid.')
  }
  const qualifierCount: unknown = tournamentData.qualifyingPlayersPerGroup
  if (
    qualifierCount !== undefined
    && qualifierCount !== null
    && (typeof qualifierCount !== 'number'
      || !Number.isInteger(qualifierCount)
      || qualifierCount < 1)
  ) {
    throw new Error('The saved group qualifier count is invalid.')
  }

  const participantIds = participantSnapshots.map((snapshot) => snapshot.id)
  const participantGroupIds = new Map<string, string>()
  for (const participantSnapshot of participantSnapshots) {
    if (!participantSnapshot.exists()) {
      throw new Error('A tournament participant no longer exists.')
    }
    const groupId: unknown = participantSnapshot.data().groupId
    if (typeof groupId !== 'string') {
      throw new Error(
        'Confirm a group assignment for every participant before generating fixtures.',
      )
    }
    participantGroupIds.set(participantSnapshot.id, groupId)
  }

  validateTournamentGroups(participantIds, groups, {
    balanced: balancedGroups === true,
    qualifyingPlayersPerGroup:
      typeof qualifierCount === 'number'
        ? qualifierCount
        : null,
  })

  for (const group of groups) {
    for (const playerId of group.playerIds) {
      if (participantGroupIds.get(playerId) !== group.id) {
        throw new Error(
          'Saved group records do not match the tournament participant assignments.',
        )
      }
    }
  }
}

function getGroupSignature(groups: readonly TournamentGroup[]): string {
  return JSON.stringify(
    groups
      .slice()
      .sort((first, second) => first.id.localeCompare(second.id))
      .map((group) => [group.id, group.name, [...group.playerIds]]),
  )
}

function getSelectedTeamSignature(
  participants: readonly DocumentSnapshot<DocumentData>[],
): string {
  const selectedTeams = participants.map((participant) => {
    const data = participant.data()
    if (!data) {
      throw new Error('A tournament participant no longer exists.')
    }
    const selectedTeamId = data.selectedTeamId
    const selectedTeamName = data.selectedTeamName

    return {
      playerId: participant.id,
      teamId: typeof selectedTeamId === 'string' ? selectedTeamId : null,
      teamName: typeof selectedTeamName === 'string' ? selectedTeamName : null,
    }
  })
  return JSON.stringify(
    selectedTeams.sort((first, second) =>
      first.playerId.localeCompare(second.playerId),
    ),
  )
}

function validateScheduledFixtureDates(
  schedule: readonly GeneratedGroupFixture[],
  scheduledAtByFixture: Readonly<Record<string, Date | null>>,
): void {
  const fixtureKeys = new Set(schedule.map(getRoundRobinFixtureKey))
  for (const [fixtureKey, scheduledAt] of Object.entries(scheduledAtByFixture)) {
    if (!fixtureKeys.has(fixtureKey)) {
      throw new Error('A schedule date does not match a generated fixture.')
    }
    if (
      scheduledAt !== null
      && (!(scheduledAt instanceof Date) || Number.isNaN(scheduledAt.getTime()))
    ) {
      throw new Error('Enter a valid date and time for each scheduled fixture.')
    }
  }
}

export async function generateTournamentFixtures(input: {
  tournamentId: string
  scheduledAtByFixture?: Readonly<Record<string, Date | null>>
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
  const matchesQuery = query(
    collection(database, 'matches'),
    where('tournamentId', '==', input.tournamentId),
    limit(1),
  )
  const [
    tournamentBefore,
    participantList,
    groupList,
    existingMatches,
  ] = await Promise.all([
    getDoc(tournamentRef),
    getDocs(participantsRef),
    getDocs(groupsRef),
    getDocs(matchesQuery),
  ])
  if (!tournamentBefore.exists()) {
    throw new Error('This tournament no longer exists.')
  }

  const tournamentBeforeData = tournamentBefore.data()
  if (!['group-stage', 'round-robin'].includes(tournamentBeforeData.format)) {
    throw new Error('Automatic round-robin fixtures are only available for group formats.')
  }
  if (
    !['upcoming', 'registration', 'team-selection', 'in-progress']
      .includes(tournamentBeforeData.status)
  ) {
    throw new Error('Fixtures cannot be generated for a completed tournament.')
  }
  if (tournamentBeforeData.groupSetupComplete !== true) {
    throw new Error('Confirm the tournament groups before generating fixtures.')
  }
  if (tournamentBeforeData.fixtureGenerationComplete === true) {
    throw new Error('Fixtures have already been generated for this tournament.')
  }
  if (!existingMatches.empty) {
    throw new Error(
      'Fixtures already exist for this tournament. Review them instead of generating duplicates.',
    )
  }

  const participantIds = participantList.docs.map((snapshot) => snapshot.id)
  const groups = parseFixtureGroups(groupList.docs)
  assertFixtureGroupAssignments(
    tournamentBeforeData,
    participantList.docs,
    groups,
  )
  const schedule = generateRoundRobinFixtures(groups)
  const scheduledAtByFixture = input.scheduledAtByFixture ?? {}
  validateScheduledFixtureDates(schedule.fixtures, scheduledAtByFixture)
  if (schedule.fixtures.length + 1 > 500) {
    throw new Error(
      'This schedule exceeds Firestore’s transaction write limit. Reduce the group sizes.',
    )
  }
  const startingMatchRevision = getMatchRevision(
    tournamentBeforeData.matchRevision,
  )
  const startingGroupSignature = getGroupSignature(groups)
  const participantRefs = participantList.docs.map((snapshot) => snapshot.ref)
  const groupRefs = groupList.docs.map((snapshot) => snapshot.ref)

  await runTransaction(database, async (transaction) => {
    const [tournamentSnapshot, participantSnapshots, groupSnapshots] =
      await Promise.all([
        transaction.get(tournamentRef),
        Promise.all(participantRefs.map((participantRef) =>
          transaction.get(participantRef),
        )),
        Promise.all(groupRefs.map((groupRef) => transaction.get(groupRef))),
      ])
    if (!tournamentSnapshot.exists()) {
      throw new Error('This tournament no longer exists.')
    }

    const tournament = tournamentSnapshot.data()
    if (
      !['group-stage', 'round-robin'].includes(tournament.format)
      || !['upcoming', 'registration', 'team-selection', 'in-progress']
        .includes(tournament.status)
    ) {
      throw new Error('Fixtures cannot be generated for a completed tournament.')
    }
    if (tournament.groupSetupComplete !== true) {
      throw new Error('Confirm the tournament groups before generating fixtures.')
    }
    if (tournament.fixtureGenerationComplete === true) {
      throw new Error('Fixtures have already been generated for this tournament.')
    }
    if (
      getMatchRevision(tournament.matchRevision) !== startingMatchRevision
    ) {
      throw new Error(
        'Fixtures changed while the schedule was being prepared. Refresh and try again.',
      )
    }
    const expectedParticipantIds = new Set(participantIds)
    if (
      participantSnapshots.some((snapshot) => !snapshot.exists())
      || participantSnapshots.length !== expectedParticipantIds.size
      || participantSnapshots.some(
        (snapshot) => !expectedParticipantIds.has(snapshot.id),
      )
    ) {
      throw new Error(
        'The tournament roster changed while the schedule was being prepared. Refresh and try again.',
      )
    }
    if (groupSnapshots.some((snapshot) => !snapshot.exists())) {
      throw new Error(
        'The saved groups changed while the schedule was being prepared. Refresh and try again.',
      )
    }

    const currentGroups = parseFixtureGroups(groupSnapshots)
    assertFixtureGroupAssignments(tournament, participantSnapshots, currentGroups)
    if (getGroupSignature(currentGroups) !== startingGroupSignature) {
      throw new Error(
        'The saved groups changed while the schedule was being prepared. Refresh and try again.',
      )
    }
    const currentSchedule = generateRoundRobinFixtures(currentGroups)
    const expectedFixtureKeys = schedule.fixtures.map(getRoundRobinFixtureKey)
    const currentFixtureKeys =
      currentSchedule.fixtures.map(getRoundRobinFixtureKey)
    if (
      currentFixtureKeys.length !== expectedFixtureKeys.length
      || currentFixtureKeys.some(
        (fixtureKey, index) => fixtureKey !== expectedFixtureKeys[index],
      )
    ) {
      throw new Error(
        'The group schedule changed while fixtures were being prepared. Refresh and try again.',
      )
    }

    for (const fixture of currentSchedule.fixtures) {
      const fixtureKey = getRoundRobinFixtureKey(fixture)
      const scheduledAt = scheduledAtByFixture[fixtureKey] ?? null
      transaction.set(
        doc(
          database,
          'matches',
          getRoundRobinFixtureDocumentId(input.tournamentId, fixture),
        ),
        {
          tournamentId: input.tournamentId,
          groupId: fixture.groupId,
          stage: 'group',
          roundNumber: fixture.roundNumber,
          homePlayerId: fixture.homePlayerId,
          awayPlayerId: fixture.awayPlayerId,
          homeTeamId: null,
          awayTeamId: null,
          score: null,
          status: 'scheduled',
          scheduledAt: scheduledAt ? Timestamp.fromDate(scheduledAt) : null,
          updatedAt: serverTimestamp(),
        },
      )
    }

    transaction.update(tournamentRef, {
      fixtureGenerationComplete: true,
      fixtureCount: currentSchedule.fixtures.length,
      fixtureGeneratedAt: serverTimestamp(),
      matchRevision: increment(1),
      updatedAt: serverTimestamp(),
    })
  })
}

export async function generateTournamentKnockout(
  tournamentId: string,
): Promise<void> {
  const database = requireFirestore()
  const tournamentRef = doc(database, 'tournaments', tournamentId)
  const participantsRef = collection(
    database,
    'tournaments',
    tournamentId,
    'participants',
  )
  const groupsRef = collection(database, 'tournaments', tournamentId, 'groups')
  const matchesRef = collection(database, 'matches')
  const matchesQuery = query(matchesRef, where('tournamentId', '==', tournamentId))
  const bracketRef = getKnockoutBracketRef(tournamentId)
  const [
    tournamentBefore,
    participantList,
    groupList,
    matchList,
    bracketBefore,
  ] = await Promise.all([
    getDoc(tournamentRef),
    getDocs(participantsRef),
    getDocs(groupsRef),
    getDocs(matchesQuery),
    getDoc(bracketRef),
  ])
  if (!tournamentBefore.exists()) {
    throw new Error('This tournament no longer exists.')
  }
  const tournamentData = tournamentBefore.data()
  if (tournamentData.format !== 'group-stage') {
    throw new Error('Automatic qualification is only available for group-stage tournaments.')
  }
  if (tournamentData.status === 'completed') {
    throw new Error('Completed tournaments cannot start knockout progression.')
  }
  if (
    tournamentData.groupSetupComplete !== true
    || tournamentData.fixtureGenerationComplete !== true
  ) {
    throw new Error('Confirm groups and generate their fixtures before qualification.')
  }
  if (bracketBefore.exists()) {
    throw new Error('Knockout progression has already started for this tournament.')
  }
  if (
    typeof tournamentData.qualifyingPlayersPerGroup !== 'number'
    || !Number.isInteger(tournamentData.qualifyingPlayersPerGroup)
    || tournamentData.qualifyingPlayersPerGroup < 1
  ) {
    throw new Error('Set a valid qualifying-player count in group setup first.')
  }

  const groups = parseFixtureGroups(groupList.docs)
  assertFixtureGroupAssignments(tournamentData, participantList.docs, groups)
  validateCompleteGroupSchedule(groups, matchList.docs)
  const matches = matchList.docs.map(parseMatch)
  const standings = calculateGroupStandings(groups, matches)
  const teamsByPlayerId = new Map(
    participantList.docs.map((participant) => {
      const selectedTeamId = participant.data().selectedTeamId
      return [
        participant.id,
        typeof selectedTeamId === 'string' ? selectedTeamId : null,
      ]
    }),
  )
  const qualificationPool = createQualificationPool(
    groups,
    standings,
    teamsByPlayerId,
  )
  const qualifiersPerGroup = tournamentData.qualifyingPlayersPerGroup
  const detectedTies = getQualificationCutoffTies(
    groups,
    standings,
    qualifiersPerGroup,
  )
  const qualificationPlayoffs = detectedTies.flatMap((tie) => {
    if (tie.candidatePlayerIds.length !== 2 || tie.requiredAdvancers !== 1) {
      return []
    }
    const [homePlayerId, awayPlayerId] = tie.candidatePlayerIds
    if (!homePlayerId || !awayPlayerId) {
      throw new Error('A qualification playoff is missing a player.')
    }
    return [{
      groupId: tie.groupId,
      matchId: getQualificationPlayoffDocumentId(tournamentId, tie.groupId),
      homePlayerId,
      awayPlayerId,
      winnerId: null,
    }]
  })
  const cutoffTies = detectedTies.map((tie) => ({
    ...tie,
    playoffMatchId:
      qualificationPlayoffs.find((playoff) => playoff.groupId === tie.groupId)
        ?.matchId ?? null,
  }))
  const adminResolutionRequired = cutoffTies.some(
    (tie) => tie.playoffMatchId === null,
  )

  let bracket: KnockoutBracket
  if (cutoffTies.length === 0) {
    const seeds = selectKnockoutSeeds(
      qualificationPool,
      qualifiersPerGroup,
      [],
      [],
    )
    bracket = createKnockoutBracket(
      tournamentId,
      seeds,
      [],
      [],
      qualificationPool,
    )
  } else {
    bracket = {
      tournamentId,
      status: adminResolutionRequired
        ? 'awaiting-admin-resolution'
        : 'awaiting-playoffs',
      cutoffTies,
      qualificationPlayoffs,
      qualificationPool,
      rounds: [],
    }
  }
  const scheduled = scheduleReadyBracketFixtures(bracket)
  bracket = scheduled.bracket
  assertProgressionWriteCount(
    2 + qualificationPlayoffs.length + scheduled.fixtures.length,
  )

  const startingMatchRevision = getMatchRevision(tournamentData.matchRevision)
  const startingGroupSignature = getGroupSignature(groups)
  const startingTeamSignature = getSelectedTeamSignature(participantList.docs)
  const participantRefs = participantList.docs.map((snapshot) => snapshot.ref)
  const groupRefs = groupList.docs.map((snapshot) => snapshot.ref)
  const matchRefs = matchList.docs.map((snapshot) => snapshot.ref)

  await runTransaction(database, async (transaction) => {
    const [
      tournamentSnapshot,
      currentBracketSnapshot,
      participantSnapshots,
      groupSnapshots,
      currentMatchSnapshots,
    ] = await Promise.all([
      transaction.get(tournamentRef),
      transaction.get(bracketRef),
      Promise.all(participantRefs.map((reference) => transaction.get(reference))),
      Promise.all(groupRefs.map((reference) => transaction.get(reference))),
      Promise.all(matchRefs.map((reference) => transaction.get(reference))),
    ])
    if (!tournamentSnapshot.exists()) {
      throw new Error('This tournament no longer exists.')
    }
    const currentTournament = tournamentSnapshot.data()
    if (
      currentTournament.format !== 'group-stage'
      || currentTournament.status === 'completed'
      || currentTournament.groupSetupComplete !== true
      || currentTournament.fixtureGenerationComplete !== true
    ) {
      throw new Error('Tournament setup changed while qualification was prepared.')
    }
    if (currentBracketSnapshot.exists()) {
      throw new Error('Knockout progression has already started for this tournament.')
    }
    if (getMatchRevision(currentTournament.matchRevision) !== startingMatchRevision) {
      throw new Error('Fixtures changed while qualification was prepared. Refresh and retry.')
    }
    if (
      participantSnapshots.length !== participantRefs.length
      || participantSnapshots.some((snapshot) => !snapshot.exists())
      || groupSnapshots.length !== groupRefs.length
      || groupSnapshots.some((snapshot) => !snapshot.exists())
      || currentMatchSnapshots.length !== matchRefs.length
      || currentMatchSnapshots.some((snapshot) => !snapshot.exists())
    ) {
      throw new Error('Tournament records changed while qualification was prepared.')
    }

    const currentGroups = parseFixtureGroups(groupSnapshots)
    if (getGroupSignature(currentGroups) !== startingGroupSignature) {
      throw new Error('The saved groups changed. Refresh and retry qualification.')
    }
    assertFixtureGroupAssignments(currentTournament, participantSnapshots, currentGroups)
    if (getSelectedTeamSignature(participantSnapshots) !== startingTeamSignature) {
      throw new Error('Player team selections changed. Refresh and retry qualification.')
    }
    validateCompleteGroupSchedule(currentGroups, currentMatchSnapshots)

    transaction.set(bracketRef, bracket)
    for (const playoff of qualificationPlayoffs) {
      transaction.set(doc(database, 'matches', playoff.matchId), {
        tournamentId,
        groupId: null,
        stage: 'qualification-playoff',
        homePlayerId: playoff.homePlayerId,
        awayPlayerId: playoff.awayPlayerId,
        homeTeamId: teamsByPlayerId.get(playoff.homePlayerId) ?? null,
        awayTeamId: teamsByPlayerId.get(playoff.awayPlayerId) ?? null,
        score: null,
        penaltyScore: null,
        status: 'scheduled',
        scheduledAt: null,
        updatedAt: serverTimestamp(),
      })
    }
    for (const fixture of scheduled.fixtures) {
      transaction.set(doc(database, 'matches', fixture.id), fixture.data)
    }
    transaction.update(tournamentRef, {
      currentStage: bracket.rounds.length > 0 ? 'knockout' : 'qualification',
      matchRevision: increment(1),
      updatedAt: serverTimestamp(),
    })
  })
}

export async function resolveTournamentQualificationTies(input: {
  tournamentId: string
  selectedPlayerIdsByGroup: Readonly<Record<string, readonly string[]>>
}): Promise<void> {
  const database = requireFirestore()
  const tournamentRef = doc(database, 'tournaments', input.tournamentId)
  const bracketRef = getKnockoutBracketRef(input.tournamentId)
  const [tournamentBefore, bracketBefore] = await Promise.all([
    getDoc(tournamentRef),
    getDoc(bracketRef),
  ])
  if (!tournamentBefore.exists()) {
    throw new Error('This tournament no longer exists.')
  }
  if (!bracketBefore.exists()) {
    throw new Error('Qualification has not started for this tournament.')
  }
  const initialTournament = tournamentBefore.data()
  const initialBracket = parseKnockoutBracket(
    bracketBefore.data(),
    input.tournamentId,
  )
  if (initialTournament.status === 'completed') {
    throw new Error('Completed tournaments cannot change qualification.')
  }
  if (initialTournament.format !== 'group-stage') {
    throw new Error('Qualification selections are only available for group-stage tournaments.')
  }
  if (initialBracket.rounds.length > 0) {
    throw new Error('Qualification is locked after the knockout bracket starts.')
  }

  const unresolvedTies = initialBracket.cutoffTies.filter(
    (tie) => tie.playoffMatchId === null && tie.selectedPlayerIds === null,
  )
  const requestedGroupIds = Object.keys(input.selectedPlayerIdsByGroup)
  if (
    requestedGroupIds.length !== unresolvedTies.length
    || unresolvedTies.some((tie) => !requestedGroupIds.includes(tie.groupId))
  ) {
    throw new Error('Select qualifiers for every unresolved group tie.')
  }
  const resolvedTies = initialBracket.cutoffTies.map((tie) => {
    if (tie.playoffMatchId) return tie
    const selectedPlayerIds = input.selectedPlayerIdsByGroup[tie.groupId]
    if (!selectedPlayerIds) return tie
    if (selectedPlayerIds.length !== tie.requiredAdvancers) {
      throw new Error(
        `Choose exactly ${tie.requiredAdvancers} qualifier${tie.requiredAdvancers === 1 ? '' : 's'} from ${tie.groupName}.`,
      )
    }
    const candidateIds = new Set(tie.candidatePlayerIds)
    if (
      new Set(selectedPlayerIds).size !== selectedPlayerIds.length
      || selectedPlayerIds.some((playerId) => !candidateIds.has(playerId))
    ) {
      throw new Error(`The selected qualifiers for ${tie.groupName} are invalid.`)
    }
    return {
      ...tie,
      selectedPlayerIds: [...selectedPlayerIds].sort(),
    }
  })

  let nextBracket: KnockoutBracket = {
    ...initialBracket,
    cutoffTies: resolvedTies,
  }
  const adminResolutionPending = resolvedTies.some(
    (tie) => tie.playoffMatchId === null && tie.selectedPlayerIds === null,
  )
  const playoffsPending = nextBracket.qualificationPlayoffs.some(
    (playoff) => playoff.winnerId === null,
  )
  let scheduledFixtures: ReturnType<typeof scheduleReadyBracketFixtures>['fixtures'] = []
  if (!adminResolutionPending && !playoffsPending) {
    const tournamentData = initialTournament
    if (
      typeof tournamentData.qualifyingPlayersPerGroup !== 'number'
      || !Number.isInteger(tournamentData.qualifyingPlayersPerGroup)
    ) {
      throw new Error('This tournament has an invalid qualifying-player count.')
    }
    const seeds = selectKnockoutSeeds(
      nextBracket.qualificationPool,
      tournamentData.qualifyingPlayersPerGroup,
      nextBracket.cutoffTies,
      nextBracket.qualificationPlayoffs,
    )
    nextBracket = createKnockoutBracket(
      input.tournamentId,
      seeds,
      nextBracket.cutoffTies,
      nextBracket.qualificationPlayoffs,
      nextBracket.qualificationPool,
    )
    const scheduled = scheduleReadyBracketFixtures(nextBracket)
    nextBracket = scheduled.bracket
    scheduledFixtures = scheduled.fixtures
  } else {
    nextBracket = {
      ...nextBracket,
      status: adminResolutionPending
        ? 'awaiting-admin-resolution'
        : 'awaiting-playoffs',
    }
  }

  assertProgressionWriteCount(2 + scheduledFixtures.length)
  const observedMatchRevision = getMatchRevision(initialTournament.matchRevision)
  await runTransaction(database, async (transaction) => {
    const [tournament, bracket] = await Promise.all([
      transaction.get(tournamentRef),
      transaction.get(bracketRef),
    ])
    if (!tournament.exists() || !bracket.exists()) {
      throw new Error('Tournament qualification records changed. Refresh and retry.')
    }
    if (
      tournament.data().status === 'completed'
      || getMatchRevision(tournament.data().matchRevision) !== observedMatchRevision
      || JSON.stringify(bracket.data()) !== JSON.stringify(bracketBefore.data())
    ) {
      throw new Error('Qualification changed while selections were being saved. Refresh and retry.')
    }
    transaction.set(bracketRef, nextBracket)
    for (const fixture of scheduledFixtures) {
      transaction.set(doc(database, 'matches', fixture.id), fixture.data)
    }
    transaction.update(tournamentRef, {
      currentStage: nextBracket.rounds.length > 0 ? 'knockout' : 'qualification',
      matchRevision: increment(1),
      updatedAt: serverTimestamp(),
    })
  })
}

export async function updateTournamentMatchStatus(
  matchId: string,
  status: MatchStatus,
): Promise<void> {
  if (!editableMatchStatuses.includes(status)) {
    throw new Error('Use the result form to mark a match completed.')
  }

  const database = requireFirestore()
  const matchRef = doc(database, 'matches', matchId)
  await runTransaction(database, async (transaction) => {
    const match = await transaction.get(matchRef)
    if (!match.exists()) throw new Error('This fixture no longer exists.')
    if (match.data().status === 'completed') {
      throw new Error('Completed match results cannot be reopened.')
    }
    const tournamentId = match.data().tournamentId
    if (typeof tournamentId !== 'string' || !tournamentId) {
      throw new Error('This fixture is not linked to a valid tournament.')
    }
    const tournamentRef = doc(
      database,
      'tournaments',
      tournamentId,
    )
    const tournament = await transaction.get(tournamentRef)
    if (!tournament.exists()) throw new Error('This tournament no longer exists.')
    if (tournament.data().status === 'completed') {
      throw new Error('Completed tournaments cannot be changed.')
    }
    transaction.update(matchRef, {
      status,
      updatedAt: serverTimestamp(),
    })
    transaction.update(tournamentRef, {
      matchRevision: increment(1),
      updatedAt: serverTimestamp(),
    })
  })
}

export async function rescheduleTournamentMatch(
  matchId: string,
  scheduledAt: Date | null,
): Promise<void> {
  if (
    scheduledAt !== null
    && (!(scheduledAt instanceof Date) || Number.isNaN(scheduledAt.getTime()))
  ) {
    throw new Error('Enter a valid match date and time.')
  }

  const database = requireFirestore()
  const matchRef = doc(database, 'matches', matchId)
  await runTransaction(database, async (transaction) => {
    const match = await transaction.get(matchRef)
    if (!match.exists()) throw new Error('This fixture no longer exists.')
    if (match.data().status === 'completed') {
      throw new Error('Completed matches cannot be rescheduled.')
    }
    if (match.data().status === 'in-progress') {
      throw new Error('In-progress matches must be returned to scheduled before rescheduling.')
    }

    const tournamentId = match.data().tournamentId
    if (typeof tournamentId !== 'string' || !tournamentId) {
      throw new Error('This fixture is not linked to a valid tournament.')
    }
    const tournamentRef = doc(database, 'tournaments', tournamentId)
    const tournament = await transaction.get(tournamentRef)
    if (!tournament.exists()) throw new Error('This tournament no longer exists.')
    if (tournament.data().status === 'completed') {
      throw new Error('Completed tournaments cannot be changed.')
    }

    transaction.update(matchRef, {
      scheduledAt: scheduledAt ? Timestamp.fromDate(scheduledAt) : null,
      updatedAt: serverTimestamp(),
    })
    transaction.update(tournamentRef, {
      matchRevision: increment(1),
      updatedAt: serverTimestamp(),
    })
  })
}

export async function saveTournamentMatchResult(
  matchId: string,
  score: MatchScore,
  penaltyScore: MatchScore | null = null,
): Promise<void> {
  validateScore(score)
  if (penaltyScore) validateScore(penaltyScore)
  const database = requireFirestore()
  const matchRef = doc(database, 'matches', matchId)
  await runTransaction(database, async (transaction) => {
    const match = await transaction.get(matchRef)
    if (!match.exists()) throw new Error('This fixture no longer exists.')
    const matchData = match.data()
    const tournamentId = matchData.tournamentId
    if (typeof tournamentId !== 'string' || !tournamentId) {
      throw new Error('This fixture is not linked to a valid tournament.')
    }
    const stage = matchStages.find((candidate) => candidate === matchData.stage)
    if (!stage) {
      throw new Error('This fixture has an unsupported match stage.')
    }
    if (
      typeof matchData.homePlayerId !== 'string'
      || typeof matchData.awayPlayerId !== 'string'
    ) {
      throw new Error('This fixture has invalid player records.')
    }
    const winnerId = getMatchWinnerId({
      stage,
      score,
      penaltyScore,
      homePlayerId: matchData.homePlayerId,
      awayPlayerId: matchData.awayPlayerId,
    })
    const tournamentRef = doc(database, 'tournaments', tournamentId)
    const tournament = await transaction.get(tournamentRef)
    if (!tournament.exists()) throw new Error('This tournament no longer exists.')
    const tournamentData = tournament.data()
    if (tournamentData.status === 'completed') {
      throw new Error('Completed tournaments cannot be changed.')
    }
    const bracketRef = getKnockoutBracketRef(tournamentId)
    if (matchData.stage === 'group') {
      const bracket = await transaction.get(bracketRef)
      if (bracket.exists()) {
        throw new Error('Group results are locked after knockout qualification begins.')
      }
      transaction.update(matchRef, {
        score,
        penaltyScore: null,
        status: 'completed',
        updatedAt: serverTimestamp(),
      })
      transaction.update(tournamentRef, {
        matchRevision: increment(1),
        updatedAt: serverTimestamp(),
      })
      return
    }

    if (matchData.stage === 'qualification-playoff') {
      const bracketSnapshot = await transaction.get(bracketRef)
      if (!bracketSnapshot.exists()) {
        throw new Error('This qualification playoff is not linked to a bracket.')
      }
      const bracket = parseKnockoutBracket(
        bracketSnapshot.data(),
        tournamentId,
      )
      const playoffIndex = bracket.qualificationPlayoffs.findIndex(
        (playoff) => playoff.matchId === matchId,
      )
      const playoff = bracket.qualificationPlayoffs[playoffIndex]
      if (!playoff || !winnerId) {
        throw new Error('This qualification playoff is missing its advancement record.')
      }
      if (
        playoff.homePlayerId !== matchData.homePlayerId
        || playoff.awayPlayerId !== matchData.awayPlayerId
      ) {
        throw new Error('The saved playoff fixture does not match qualification records.')
      }
      if (
        playoff.winnerId
        && playoff.winnerId !== winnerId
        && bracket.rounds.length > 0
      ) {
        throw new Error(
          'This correction changes the advancing player after the knockout bracket has started.',
        )
      }
      const qualificationPlayoffs = bracket.qualificationPlayoffs.map(
        (item, index) =>
          index === playoffIndex ? { ...item, winnerId } : item,
      )
      let nextBracket: KnockoutBracket = {
        ...bracket,
        qualificationPlayoffs,
      }
      const adminResolutionPending = nextBracket.cutoffTies.some(
        (tie) => tie.playoffMatchId === null && tie.selectedPlayerIds === null,
      )
      const playoffsPending = qualificationPlayoffs.some(
        (item) => item.winnerId === null,
      )
      let fixtures: ReturnType<typeof scheduleReadyBracketFixtures>['fixtures'] = []
      if (bracket.rounds.length > 0) {
        nextBracket = {
          ...bracket,
          qualificationPlayoffs,
        }
      } else if (!adminResolutionPending && !playoffsPending) {
        if (
          typeof tournamentData.qualifyingPlayersPerGroup !== 'number'
          || !Number.isInteger(tournamentData.qualifyingPlayersPerGroup)
        ) {
          throw new Error('This tournament has an invalid qualifying-player count.')
        }
        const seeds = selectKnockoutSeeds(
          nextBracket.qualificationPool,
          tournamentData.qualifyingPlayersPerGroup,
          nextBracket.cutoffTies,
          qualificationPlayoffs,
        )
        nextBracket = createKnockoutBracket(
          tournamentId,
          seeds,
          nextBracket.cutoffTies,
          qualificationPlayoffs,
          nextBracket.qualificationPool,
        )
        const scheduled = scheduleReadyBracketFixtures(nextBracket)
        nextBracket = scheduled.bracket
        fixtures = scheduled.fixtures
      } else {
        nextBracket = {
          ...nextBracket,
          status: adminResolutionPending
            ? 'awaiting-admin-resolution'
            : 'awaiting-playoffs',
        }
      }

      assertProgressionWriteCount(3 + fixtures.length)
      transaction.update(matchRef, {
        score,
        penaltyScore,
        status: 'completed',
        updatedAt: serverTimestamp(),
      })
      transaction.set(bracketRef, nextBracket)
      for (const fixture of fixtures) {
        transaction.set(doc(database, 'matches', fixture.id), fixture.data)
      }
      transaction.update(tournamentRef, {
        currentStage: nextBracket.rounds.length > 0 ? 'knockout' : 'qualification',
        matchRevision: increment(1),
        updatedAt: serverTimestamp(),
      })
      return
    }

    const bracketRound = matchData.bracketRound
    const bracketPosition = matchData.bracketMatchIndex
    if (typeof bracketRound === 'number' || typeof bracketPosition === 'number') {
      if (
        typeof bracketRound !== 'number'
        || typeof bracketPosition !== 'number'
        || !Number.isInteger(bracketRound)
        || !Number.isInteger(bracketPosition)
        || bracketRound < 1
        || bracketPosition < 0
        || !winnerId
      ) {
        throw new Error('This knockout fixture has invalid bracket information.')
      }
      const bracketSnapshot = await transaction.get(bracketRef)
      if (!bracketSnapshot.exists()) {
        throw new Error('This knockout fixture is not linked to a bracket.')
      }
      const bracket = parseKnockoutBracket(
        bracketSnapshot.data(),
        tournamentId,
      )
      const bracketMatch = bracket.rounds
        .find((round) => round.round === bracketRound)
        ?.matches[bracketPosition]
      if (!bracketMatch || bracketMatch.matchId !== matchId) {
        throw new Error('This fixture does not match the saved knockout bracket.')
      }
      if (
        bracketMatch.home.playerId !== matchData.homePlayerId
        || bracketMatch.away.playerId !== matchData.awayPlayerId
      ) {
        throw new Error('The fixture players do not match the saved knockout bracket.')
      }
      if (
        bracketMatch.status === 'completed'
        && bracketMatch.winnerId !== winnerId
      ) {
        const nextMatch = bracketMatch.nextMatchId
          ? bracket.rounds
            .find((round) => round.round === bracketRound + 1)
            ?.matches.find((item) => item.id === bracketMatch.nextMatchId)
          : null
        if (
          nextMatch
          && (nextMatch.status === 'scheduled' || nextMatch.status === 'completed')
        ) {
          throw new Error(
            'This correction changes the advancing player, but the next knockout fixture already exists. Resolve that fixture before changing the result.',
          )
        }
      }
      let nextBracket = applyKnockoutMatchWinner(
        bracket,
        bracketRound,
        bracketPosition,
        {
          playerId: winnerId,
          teamId:
            winnerId === matchData.homePlayerId
              ? (typeof matchData.homeTeamId === 'string' ? matchData.homeTeamId : null)
              : (typeof matchData.awayTeamId === 'string' ? matchData.awayTeamId : null),
          resolved: true,
        },
      )
      const scheduled = scheduleReadyBracketFixtures(nextBracket)
      nextBracket = scheduled.bracket

      let winnerParticipantRef: DocumentReference<DocumentData> | null = null
      let runnerUpParticipantRef: DocumentReference<DocumentData> | null = null
      if (nextBracket.status === 'completed') {
        const finalMatch = nextBracket.rounds
          .flatMap((round) => round.matches)
          .find((item) => item.id === bracketMatch.id)
        const runnerUpId =
          finalMatch?.home.playerId === winnerId
            ? finalMatch.away.playerId
            : finalMatch?.home.playerId
        if (!runnerUpId) {
          throw new Error('The completed final is missing its runner-up.')
        }
        winnerParticipantRef = doc(
          database,
          'tournaments',
          tournamentId,
          'participants',
          winnerId,
        )
        runnerUpParticipantRef = doc(
          database,
          'tournaments',
          tournamentId,
          'participants',
          runnerUpId,
        )
        const [winnerParticipant, runnerUpParticipant] = await Promise.all([
          transaction.get(winnerParticipantRef),
          transaction.get(runnerUpParticipantRef),
        ])
        if (!winnerParticipant.exists() || !runnerUpParticipant.exists()) {
          throw new Error('The final players must be on the tournament roster.')
        }
      }

      assertProgressionWriteCount(
        3 + scheduled.fixtures.length
        + (nextBracket.status === 'completed' ? 2 : 0),
      )
      transaction.update(matchRef, {
        score,
        penaltyScore,
        status: 'completed',
        updatedAt: serverTimestamp(),
      })
      transaction.set(bracketRef, nextBracket)
      for (const fixture of scheduled.fixtures) {
        transaction.set(doc(database, 'matches', fixture.id), fixture.data)
      }
      transaction.update(tournamentRef, {
        ...(nextBracket.status === 'completed'
          ? {
              status: 'completed',
              currentStage: 'completed',
              winnerId,
              runnerUpId: runnerUpParticipantRef?.id ?? null,
            }
          : { currentStage: 'knockout' }),
        matchRevision: increment(1),
        updatedAt: serverTimestamp(),
      })
      if (winnerParticipantRef && runnerUpParticipantRef) {
        transaction.update(winnerParticipantRef, { placement: 1 })
        transaction.update(runnerUpParticipantRef, { placement: 2 })
      }
      return
    }

    transaction.update(matchRef, {
      score,
      penaltyScore,
      status: 'completed',
      updatedAt: serverTimestamp(),
    })
    transaction.update(tournamentRef, {
      matchRevision: increment(1),
      updatedAt: serverTimestamp(),
    })
  })
}

export async function updateTournamentMatchScore(
  matchId: string,
  score: MatchScore,
): Promise<void> {
  validateScore(score)
  const database = requireFirestore()
  const matchRef = doc(database, 'matches', matchId)
  await runTransaction(database, async (transaction) => {
    const match = await transaction.get(matchRef)
    if (!match.exists()) throw new Error('This fixture no longer exists.')
    if (match.data().status !== 'in-progress') {
      throw new Error('Only an in-progress match can have its live score updated.')
    }

    const tournamentId = match.data().tournamentId
    if (typeof tournamentId !== 'string' || !tournamentId) {
      throw new Error('This fixture is not linked to a valid tournament.')
    }
    const tournamentRef = doc(database, 'tournaments', tournamentId)
    const tournament = await transaction.get(tournamentRef)
    if (!tournament.exists()) throw new Error('This tournament no longer exists.')
    if (tournament.data().status === 'completed') {
      throw new Error('Completed tournaments cannot be changed.')
    }

    transaction.update(matchRef, {
      score,
      status: 'in-progress',
      updatedAt: serverTimestamp(),
    })
    transaction.update(tournamentRef, {
      matchRevision: increment(1),
      updatedAt: serverTimestamp(),
    })
  })
}

export async function completeTournament(
  tournamentId: string,
  winnerId: string,
  runnerUpId: string,
): Promise<void> {
  if (!winnerId || !runnerUpId || winnerId === runnerUpId) {
    throw new Error('Choose two different players for champion and runner-up.')
  }

  const database = requireFirestore()
  const tournamentRef = doc(database, 'tournaments', tournamentId)
  const initialTournament = await getDoc(tournamentRef)
  if (!initialTournament.exists()) {
    throw new Error('This tournament no longer exists.')
  }
  if (initialTournament.data().status === 'completed') {
    throw new Error('This tournament has already been completed.')
  }
  if (initialTournament.data().format === 'group-stage') {
    throw new Error('Use knockout progression to complete a group-stage tournament.')
  }
  const observedMatchRevision = getMatchRevision(
    initialTournament.data().matchRevision,
  )
  const matchSnapshots = await getDocs(
    query(
      collection(database, 'matches'),
      where('tournamentId', '==', tournamentId),
    ),
  )
  if (matchSnapshots.empty) {
    throw new Error('Schedule and complete at least one fixture before finishing.')
  }

  for (const match of matchSnapshots.docs) {
    const data = match.data()
    if (data.status !== 'completed' || !isValidScore(data.score)) {
      throw new Error('Complete every fixture and save its score before finishing.')
    }
    const stage = matchStages.find((candidate) => candidate === data.stage)
    if (!stage) {
      throw new Error('A fixture has an unsupported match stage.')
    }
    if (stage !== 'group' && (
      typeof data.homePlayerId !== 'string'
      || typeof data.awayPlayerId !== 'string'
    )) {
      throw new Error('A knockout fixture has invalid player records.')
    }
    if (stage !== 'group') {
      getMatchWinnerId({
        stage,
        score: data.score,
        penaltyScore: getOptionalPenaltyScore(data.penaltyScore),
        homePlayerId: data.homePlayerId,
        awayPlayerId: data.awayPlayerId,
      })
    }
  }

  const winnerRef = doc(
    database,
    'tournaments',
    tournamentId,
    'participants',
    winnerId,
  )
  const runnerUpRef = doc(
    database,
    'tournaments',
    tournamentId,
    'participants',
    runnerUpId,
  )
  const matchRefs = matchSnapshots.docs.map((match) =>
    doc(database, 'matches', match.id),
  )

  await runTransaction(database, async (transaction) => {
    const snapshots = await Promise.all(
      [tournamentRef, winnerRef, runnerUpRef, ...matchRefs].map((reference) =>
        transaction.get(reference),
      ),
    )
    const tournament = snapshots[0]
    const winner = snapshots[1]
    const runnerUp = snapshots[2]
    const currentMatches = snapshots.slice(3)
    if (!tournament || !winner || !runnerUp) {
      throw new Error('Could not read the tournament completion records.')
    }
    if (!tournament.exists()) throw new Error('This tournament no longer exists.')
    if (tournament.data().status === 'completed') {
      throw new Error('This tournament has already been completed.')
    }
    const currentMatchRevision = getMatchRevision(
      tournament.data().matchRevision,
    )
    if (currentMatchRevision !== observedMatchRevision) {
      throw new Error('Fixtures changed while finishing. Refresh and try again.')
    }
    if (!winner.exists() || !runnerUp.exists()) {
      throw new Error('Champion and runner-up must be on this tournament roster.')
    }

    const finalMatches: {
      winnerId: string
      runnerUpId: string
    }[] = []
    for (const match of currentMatches) {
      if (!match.exists()) {
        throw new Error('Fixtures changed while finishing. Refresh and try again.')
      }
      const data = match.data()
      if (data.status !== 'completed' || !isValidScore(data.score)) {
        throw new Error('Complete every fixture and save its score before finishing.')
      }
      const stage = matchStages.find((candidate) => candidate === data.stage)
      if (!stage) {
        throw new Error('A fixture has an unsupported match stage.')
      }
      if (stage !== 'group' && (
        typeof data.homePlayerId !== 'string'
        || typeof data.awayPlayerId !== 'string'
      )) {
        throw new Error('A knockout fixture has invalid player records.')
      }
      if (stage !== 'group') {
        getMatchWinnerId({
          stage,
          score: data.score,
          penaltyScore: getOptionalPenaltyScore(data.penaltyScore),
          homePlayerId: data.homePlayerId,
          awayPlayerId: data.awayPlayerId,
        })
      }
      if (stage === 'final') {
        if (
          typeof data.homePlayerId !== 'string'
          || typeof data.awayPlayerId !== 'string'
        ) {
          throw new Error('The final fixture has invalid player records.')
        }
        const finalWinnerId = getMatchWinnerId({
          stage: 'final',
          score: data.score,
          penaltyScore: getOptionalPenaltyScore(data.penaltyScore),
          homePlayerId: data.homePlayerId,
          awayPlayerId: data.awayPlayerId,
        })
        if (!finalWinnerId) {
          throw new Error('The final result must determine a winner.')
        }
        finalMatches.push({
          winnerId: finalWinnerId,
          runnerUpId:
            finalWinnerId === data.homePlayerId
              ? data.awayPlayerId
              : data.homePlayerId,
        })
      }
    }
    if (finalMatches.length > 1) {
      throw new Error('This tournament has multiple final fixtures; ask an admin to review it.')
    }
    const finalMatch = finalMatches[0]
    if (finalMatch) {
      if (winnerId !== finalMatch.winnerId || runnerUpId !== finalMatch.runnerUpId) {
        throw new Error('The champion and runner-up must match the final result.')
      }
    }

    transaction.update(tournamentRef, {
      status: 'completed',
      winnerId,
      runnerUpId,
      updatedAt: serverTimestamp(),
    })
    transaction.update(winnerRef, { placement: 1 })
    transaction.update(runnerUpRef, { placement: 2 })
  })
}
