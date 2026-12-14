import type { Match, Standing, TournamentGroup } from '../types/domain'

type MutableStanding = Standing

function compareRanking(first: Standing, second: Standing): number {
  return (
    second.points - first.points
    || second.goalDifference - first.goalDifference
    || second.goalsFor - first.goalsFor
  )
}

function validateScore(match: Match) {
  if (
    !match.score
    || !Number.isInteger(match.score.home)
    || !Number.isInteger(match.score.away)
    || match.score.home < 0
    || match.score.away < 0
  ) {
    throw new Error(`Completed group match "${match.id}" has no valid score.`)
  }
}

export function calculateGroupStandings(
  groups: readonly TournamentGroup[],
  matches: readonly Match[],
): Standing[] {
  const standingsByGroup = new Map<string, Map<string, MutableStanding>>()
  const groupByPlayer = new Map<string, string>()

  for (const group of groups) {
    if (standingsByGroup.has(group.id)) {
      throw new Error(`Tournament contains duplicate group "${group.id}".`)
    }
    const standings = new Map<string, MutableStanding>()
    for (const playerId of group.playerIds) {
      if (groupByPlayer.has(playerId)) {
        throw new Error(`Player "${playerId}" is assigned to multiple groups.`)
      }
      groupByPlayer.set(playerId, group.id)
      standings.set(playerId, {
        playerId,
        groupId: group.id,
        position: null,
        played: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: 0,
      })
    }
    standingsByGroup.set(group.id, standings)
  }

  for (const match of matches) {
    if (match.stage !== 'group') continue
    if (!match.groupId) {
      throw new Error(`Group match "${match.id}" is missing its group.`)
    }
    const groupStandings = standingsByGroup.get(match.groupId)
    if (!groupStandings) {
      throw new Error(`Group match "${match.id}" references an unknown group.`)
    }
    const home = groupStandings.get(match.homePlayerId)
    const away = groupStandings.get(match.awayPlayerId)
    if (!home || !away || home === away) {
      throw new Error(`Group match "${match.id}" has invalid group participants.`)
    }
    if (match.status !== 'completed') continue
    validateScore(match)

    const score = match.score
    if (!score) continue
    home.played += 1
    away.played += 1
    home.goalsFor += score.home
    home.goalsAgainst += score.away
    away.goalsFor += score.away
    away.goalsAgainst += score.home

    if (score.home > score.away) {
      home.wins += 1
      home.points += 3
      away.losses += 1
    } else if (score.home < score.away) {
      away.wins += 1
      away.points += 3
      home.losses += 1
    } else {
      home.draws += 1
      away.draws += 1
      home.points += 1
      away.points += 1
    }
  }

  const result: Standing[] = []
  for (const group of groups) {
    const groupStandings = standingsByGroup.get(group.id)
    if (!groupStandings) continue
    const rows = [...groupStandings.values()]
    for (const standing of rows) {
      standing.goalDifference = standing.goalsFor - standing.goalsAgainst
    }
    rows.sort(
      (first, second) =>
        compareRanking(first, second)
        || first.playerId.localeCompare(second.playerId),
    )

    let position = 1
    for (let index = 0; index < rows.length; index += 1) {
      const standing = rows[index]
      if (!standing) continue
      const previous = rows[index - 1]
      if (previous && compareRanking(previous, standing) !== 0) {
        position = index + 1
      }
      standing.position = position
      result.push(standing)
    }
  }

  return result
}
