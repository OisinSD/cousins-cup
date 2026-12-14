import type {
  Match,
  PlayerCareerStats,
  TournamentParticipationRecord,
} from '../types/domain'

export function calculatePlayerCareerStats(
  playerId: string,
  matches: readonly Match[],
  participations: readonly TournamentParticipationRecord[],
): PlayerCareerStats {
  let matchesPlayed = 0
  let wins = 0
  let draws = 0
  let losses = 0
  let goalsScored = 0
  let goalsConceded = 0

  for (const match of matches) {
    if (match.status !== 'completed' || !match.score) continue

    const playerIsHome = match.homePlayerId === playerId
    const playerIsAway = match.awayPlayerId === playerId
    if (!playerIsHome && !playerIsAway) continue

    matchesPlayed += 1
    const scored = playerIsHome ? match.score.home : match.score.away
    const conceded = playerIsHome ? match.score.away : match.score.home
    goalsScored += scored
    goalsConceded += conceded

    if (scored > conceded) {
      wins += 1
    } else if (scored === conceded) {
      draws += 1
    } else {
      losses += 1
    }
  }

  const tournamentWins = participations.filter(
    (participation) => participation.placement === 1,
  ).length
  const runnerUpFinishes = participations.filter(
    (participation) => participation.placement === 2,
  ).length

  return {
    totalTournaments: participations.length,
    tournamentWins,
    runnerUpFinishes,
    matchesPlayed,
    wins,
    draws,
    losses,
    goalsScored,
    goalsConceded,
    goalDifference: goalsScored - goalsConceded,
    winPercentage:
      matchesPlayed === 0 ? 0 : Math.round((wins / matchesPlayed) * 1000) / 10,
    averageGoalsPerMatch:
      matchesPlayed === 0
        ? 0
        : Math.round((goalsScored / matchesPlayed) * 100) / 100,
  }
}
