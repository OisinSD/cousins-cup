export type UserRole = 'admin' | 'player'

export type TournamentStatus =
  | 'upcoming'
  | 'registration'
  | 'team-selection'
  | 'in-progress'
  | 'completed'

export type TournamentFormat = 'group-stage' | 'round-robin' | 'knockout'
export type GroupAllocationMode = 'random' | 'manual' | 'single'

export type TeamCategory = 'club' | 'national'

export type MatchStatus =
  | 'scheduled'
  | 'in-progress'
  | 'completed'
  | 'postponed'

export type MatchStage =
  | 'group'
  | 'qualification-playoff'
  | 'round-of-1024'
  | 'round-of-512'
  | 'round-of-256'
  | 'round-of-128'
  | 'round-of-64'
  | 'round-of-32'
  | 'round-of-16'
  | 'quarter-final'
  | 'semi-final'
  | 'third-place'
  | 'final'

export interface PlayerProfile {
  id: string
  username: string
  displayName: string
  joinedAt: Date
  avatarPath: string | null
}

export interface Team {
  id: string
  name: string
  category: TeamCategory
  badgePath?: string
}

export interface Tournament {
  id: string
  name: string
  year: number
  description?: string
  format: TournamentFormat
  status: TournamentStatus
  createdAt: Date | null
  participantCount?: number
  winnerId?: string | null
  runnerUpId?: string | null
  currentStage?: string | null
  groupSetupComplete?: boolean
  groupCount?: number
  qualifyingPlayersPerGroup?: number | null
  groupAllocationMode?: GroupAllocationMode
  balancedGroups?: boolean
  fixtureGenerationComplete?: boolean
  fixtureCount?: number
}

export interface TournamentParticipant {
  tournamentId: string
  playerId: string
  groupId: string | null
  allocatedTeamIds: readonly string[]
  selectedTeamId: string | null
  selectedTeamName: string | null
  placement: number | null
}

export interface MatchScore {
  home: number
  away: number
}

export interface Match {
  id: string
  tournamentId: string
  groupId: string | null
  stage: MatchStage
  homePlayerId: string
  awayPlayerId: string
  homeTeamId: string | null
  awayTeamId: string | null
  score: MatchScore | null
  penaltyScore?: MatchScore | null
  status: MatchStatus
  scheduledAt: Date | null
  updatedAt: Date | null
  roundNumber?: number
  bracketRound?: number
  bracketMatchIndex?: number
}

export interface Standing {
  playerId: string
  groupId: string | null
  position: number | null
  played: number
  wins: number
  draws: number
  losses: number
  goalsFor: number
  goalsAgainst: number
  goalDifference: number
  points: number
  updatedAt?: Date | null
}

export interface TournamentGroup {
  id: string
  name: string
  playerIds: readonly string[]
}

export type KnockoutBracketStatus =
  | 'awaiting-admin-resolution'
  | 'awaiting-playoffs'
  | 'in-progress'
  | 'completed'

export type KnockoutBracketMatchStatus =
  | 'pending'
  | 'ready'
  | 'scheduled'
  | 'completed'
  | 'bye'
  | 'empty'

export interface KnockoutEntrantSlot {
  playerId: string | null
  teamId: string | null
  resolved: boolean
}

export interface KnockoutBracketMatch {
  id: string
  round: number
  position: number
  stage: MatchStage
  home: KnockoutEntrantSlot
  away: KnockoutEntrantSlot
  matchId: string | null
  winnerId: string | null
  status: KnockoutBracketMatchStatus
  nextMatchId: string | null
  nextSlot: 'home' | 'away' | null
}

export interface KnockoutBracketRound {
  round: number
  stage: MatchStage
  matches: readonly KnockoutBracketMatch[]
}

export interface QualificationCutoffTie {
  groupId: string
  groupName: string
  position: number
  requiredAdvancers: number
  candidatePlayerIds: readonly string[]
  selectedPlayerIds: readonly string[] | null
  playoffMatchId: string | null
}

export interface QualificationPlayoff {
  groupId: string
  matchId: string
  homePlayerId: string
  awayPlayerId: string
  winnerId: string | null
}

export interface KnockoutSeed {
  playerId: string
  teamId: string | null
  groupId: string
  groupName: string
  groupPosition: number
  points: number
  goalDifference: number
  goalsFor: number
}

export interface KnockoutBracket {
  tournamentId: string
  status: KnockoutBracketStatus
  cutoffTies: readonly QualificationCutoffTie[]
  qualificationPlayoffs: readonly QualificationPlayoff[]
  qualificationPool: readonly KnockoutSeed[]
  rounds: readonly KnockoutBracketRound[]
}

export interface TournamentAnnouncement {
  id: string
  title: string
  body: string
  createdAt: Date
  tournamentId: string | null
}

export interface PlayerCareerStats {
  totalTournaments: number
  tournamentWins: number
  runnerUpFinishes: number
  matchesPlayed: number
  wins: number
  draws: number
  losses: number
  goalsScored: number
  goalsConceded: number
  goalDifference: number
  winPercentage: number
  averageGoalsPerMatch: number
}

export interface TournamentParticipationRecord extends TournamentParticipant {
  tournament: Tournament
}

export interface TournamentArchive {
  tournament: Tournament
  participants: readonly TournamentParticipant[]
  groups: readonly TournamentGroup[]
  matches: readonly Match[]
  standings: readonly Standing[]
  knockoutBracket: KnockoutBracket | null
  playersById: ReadonlyMap<string, PlayerProfile>
  teamNamesById: ReadonlyMap<string, string>
  teamBadgePathsById: ReadonlyMap<string, string>
}
