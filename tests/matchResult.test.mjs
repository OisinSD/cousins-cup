import assert from 'node:assert/strict'
import test from 'node:test'
import { getMatchWinnerId } from '../src/utils/matchResult.ts'

const players = {
  homePlayerId: 'home',
  awayPlayerId: 'away',
}

test('allows regulation draws in group matches without a penalty score', () => {
  assert.equal(
    getMatchWinnerId({
      stage: 'group',
      score: { home: 2, away: 2 },
      penaltyScore: null,
      ...players,
    }),
    null,
  )
})

test('advances the player with the higher penalty score after a knockout draw', () => {
  assert.equal(
    getMatchWinnerId({
      stage: 'final',
      score: { home: 1, away: 1 },
      penaltyScore: { home: 4, away: 3 },
      ...players,
    }),
    'home',
  )
  assert.equal(
    getMatchWinnerId({
      stage: 'semi-final',
      score: { home: 0, away: 0 },
      penaltyScore: { home: 2, away: 5 },
      ...players,
    }),
    'away',
  )
})

test('rejects knockout draws without a decisive penalty result', () => {
  assert.throws(
    () =>
      getMatchWinnerId({
        stage: 'qualification-playoff',
        score: { home: 1, away: 1 },
        penaltyScore: null,
        ...players,
      }),
    /decisive penalty shootout score/,
  )
  assert.throws(
    () =>
      getMatchWinnerId({
        stage: 'quarter-final',
        score: { home: 1, away: 1 },
        penaltyScore: { home: 2, away: 2 },
        ...players,
      }),
    /decisive penalty shootout score/,
  )
})

test('rejects penalty scores when regulation has a winner', () => {
  assert.throws(
    () =>
      getMatchWinnerId({
        stage: 'round-of-16',
        score: { home: 2, away: 1 },
        penaltyScore: { home: 3, away: 2 },
        ...players,
      }),
    /only recorded when the match is tied/,
  )
})
