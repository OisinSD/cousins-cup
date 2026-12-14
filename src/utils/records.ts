import type {
  Match,
  PlayerCareerStats,
  PlayerProfile,
  Tournament,
  TournamentParticipationRecord,
} from '../types/domain'
import { calculatePlayerCareerStats } from './playerStats'

export type RecordCategory = 'titles' | 'wins' | 'goals' | 'winRate'

export interface PlayerRecord {
  player: PlayerProfile
  stats: PlayerCareerStats
}

export interface SeasonGoalTotal {
  year: number
  goals: number
}

export function buildPlayerRecords(
  players: readonly PlayerProfile[],
  matches: readonly Match[],
  participations: readonly TournamentParticipationRecord[],
): PlayerRecord[] {
  const participationsByPlayer = new Map<string, TournamentParticipationRecord[]>()
  for (const participation of participations) {
    const playerRecords = participationsByPlayer.get(participation.playerId) ?? []
    playerRecords.push(participation)
    participationsByPlayer.set(participation.playerId, playerRecords)
  }

  return players.map((player) => ({
    player,
    stats: calculatePlayerCareerStats(
      player.id,
      matches,
      participationsByPlayer.get(player.id) ?? [],
    ),
  }))
}

export function rankPlayerRecords(
  records: readonly PlayerRecord[],
  category: RecordCategory,
): PlayerRecord[] {
  const hasRelevantData = (record: PlayerRecord) =>
    category === 'titles'
      ? record.stats.tournamentWins > 0
      : record.stats.matchesPlayed > 0

  return records
    .filter(hasRelevantData)
    .slice()
    .sort((first, second) =>
      getRecordMetricValue(second, category)
      - getRecordMetricValue(first, category)
      || second.stats.matchesPlayed - first.stats.matchesPlayed
      || first.player.displayName.localeCompare(second.player.displayName),
    )
}

export function getRecordMetricValue(
  record: PlayerRecord,
  category: RecordCategory,
): number {
  switch (category) {
    case 'titles':
      return record.stats.tournamentWins
    case 'wins':
      return record.stats.wins
    case 'goals':
      return record.stats.goalsScored
    case 'winRate':
      return record.stats.winPercentage
  }
}

export function calculateSeasonGoalTotals(
  matches: readonly Match[],
  tournaments: readonly Tournament[],
): SeasonGoalTotal[] {
  const yearByTournamentId = new Map<string, number>(
    tournaments.map((tournament) => [tournament.id, tournament.year] as const),
  )
  const goalsByYear = new Map<number, number>()

  for (const match of matches) {
    if (match.status !== 'completed' || !match.score) continue
    const year = yearByTournamentId.get(match.tournamentId)
    if (year === undefined) continue
    goalsByYear.set(
      year,
      (goalsByYear.get(year) ?? 0) + match.score.home + match.score.away,
    )
  }

  return [...goalsByYear.entries()]
    .map(([year, goals]) => ({ year, goals }))
    .sort((first, second) => first.year - second.year)
}
