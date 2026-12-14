import type {
  MatchStage,
  MatchStatus,
  TournamentFormat,
  TournamentStatus,
} from '../types/domain'

const tournamentFormatLabels: Record<TournamentFormat, string> = {
  'group-stage': 'Group stage',
  'round-robin': 'Round robin',
  knockout: 'Knockout',
}

const tournamentStatusLabels: Record<TournamentStatus, string> = {
  upcoming: 'Upcoming',
  registration: 'Registration open',
  'team-selection': 'Team selection',
  'in-progress': 'In progress',
  completed: 'Completed',
}

const matchStageLabels: Record<MatchStage, string> = {
  group: 'Group stage',
  'qualification-playoff': 'Qualification playoff',
  'round-of-1024': 'Round of 1024',
  'round-of-512': 'Round of 512',
  'round-of-256': 'Round of 256',
  'round-of-128': 'Round of 128',
  'round-of-64': 'Round of 64',
  'round-of-32': 'Round of 32',
  'round-of-16': 'Round of 16',
  'quarter-final': 'Quarter-final',
  'semi-final': 'Semi-final',
  'third-place': 'Third-place match',
  final: 'Final',
}

const matchStatusLabels: Record<MatchStatus, string> = {
  scheduled: 'Scheduled',
  'in-progress': 'In progress',
  completed: 'Completed',
  postponed: 'Postponed',
}

export function formatTournamentFormat(format: TournamentFormat) {
  return tournamentFormatLabels[format]
}

export function formatTournamentStatus(status: TournamentStatus) {
  return tournamentStatusLabels[status]
}

export function formatMatchStage(stage: MatchStage) {
  return matchStageLabels[stage]
}

export function formatMatchStatus(status: MatchStatus) {
  return matchStatusLabels[status]
}

export function formatShortDateTime(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function formatShortDate(date: Date) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
  }).format(date)
}
