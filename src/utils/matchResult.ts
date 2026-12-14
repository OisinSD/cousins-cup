import type { MatchScore, MatchStage } from '../types/domain'

export function getMatchWinnerId(input: {
  stage: MatchStage
  score: MatchScore
  penaltyScore: MatchScore | null
  homePlayerId: string
  awayPlayerId: string
}): string | null {
  if (input.score.home === input.score.away) {
    if (input.stage === 'group') {
      if (input.penaltyScore) {
        throw new Error('Group-stage draws do not use penalty scores.')
      }
      return null
    }
    if (!input.penaltyScore || input.penaltyScore.home === input.penaltyScore.away) {
      throw new Error('A tied knockout score needs a decisive penalty shootout score.')
    }
    return input.penaltyScore.home > input.penaltyScore.away
      ? input.homePlayerId
      : input.awayPlayerId
  }
  if (input.penaltyScore) {
    throw new Error('Penalty scores are only recorded when the match is tied.')
  }
  return input.score.home > input.score.away
    ? input.homePlayerId
    : input.awayPlayerId
}
