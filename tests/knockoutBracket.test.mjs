import assert from 'node:assert/strict'
import test from 'node:test'
import {
  applyKnockoutMatchWinner,
  createKnockoutBracket,
  getBracketSeedOrder,
  getQualificationCutoffTies,
  getReadyKnockoutMatches,
  selectKnockoutSeeds,
} from '../src/utils/knockoutBracket.ts'

function standing(playerId, groupId, position, points = 0) {
  return {
    playerId,
    groupId,
    position,
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDifference: 0,
    points,
  }
}

function seed(playerId, groupId, groupPosition) {
  return {
    playerId,
    teamId: null,
    groupId,
    groupName: groupId,
    groupPosition,
    points: 10 - groupPosition,
    goalDifference: 0,
    goalsFor: 0,
  }
}

test('finds a two-player tie that crosses the qualifying cutoff', () => {
  const ties = getQualificationCutoffTies(
    [{ id: 'a', name: 'Group A', playerIds: ['p1', 'p2', 'p3', 'p4'] }],
    [
      standing('p1', 'a', 1),
      standing('p2', 'a', 2),
      standing('p3', 'a', 2),
      standing('p4', 'a', 4),
    ],
    2,
  )

  assert.deepEqual(ties, [{
    groupId: 'a',
    groupName: 'Group A',
    position: 2,
    requiredAdvancers: 1,
    candidatePlayerIds: ['p2', 'p3'],
    selectedPlayerIds: null,
    playoffMatchId: null,
  }])
})

test('requires an exact admin selection for a three-player cutoff tie', () => {
  const pool = [
    seed('p1', 'a', 1),
    seed('p2', 'a', 2),
    seed('p3', 'a', 2),
    seed('p4', 'a', 2),
  ]
  const tie = {
    groupId: 'a',
    groupName: 'Group A',
    position: 2,
    requiredAdvancers: 1,
    candidatePlayerIds: ['p2', 'p3', 'p4'],
    selectedPlayerIds: ['p3'],
    playoffMatchId: null,
  }

  assert.deepEqual(
    selectKnockoutSeeds(pool, 2, [tie], []).map((item) => item.playerId),
    ['p1', 'p3'],
  )
})

test('seeds a six-player field with byes and separates groups where possible', () => {
  assert.deepEqual(getBracketSeedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6])
  const seeds = [
    seed('a1', 'a', 1),
    seed('b1', 'b', 1),
    seed('c1', 'c', 1),
    seed('a2', 'a', 2),
    seed('b2', 'b', 2),
    seed('c2', 'c', 2),
  ]
  const bracket = createKnockoutBracket('tournament', seeds, [], [])
  const openingMatches = bracket.rounds[0].matches
  const byes = openingMatches.filter((match) => match.status === 'bye')

  assert.equal(byes.length, 2)
  assert.equal(getReadyKnockoutMatches(bracket).length, 2)
  assert.ok(openingMatches.every(
    (match) =>
      !match.home.playerId
      || !match.away.playerId
      || match.home.playerId === match.away.playerId
      || seeds.find((item) => item.playerId === match.home.playerId)?.groupId
        !== seeds.find((item) => item.playerId === match.away.playerId)?.groupId,
  ))
})

test('supports bracket rounds larger than 64 slots', () => {
  const seeds = Array.from({ length: 65 }, (_, index) =>
    seed(`p${index + 1}`, `g${index + 1}`, 1),
  )
  const bracket = createKnockoutBracket('tournament', seeds, [], [])

  assert.equal(bracket.rounds[0].stage, 'round-of-128')
  assert.equal(bracket.rounds[0].matches.filter((match) => match.status === 'bye').length, 63)
  assert.equal(
    bracket.rounds[0].matches.filter((match) => match.status === 'ready').length,
    1,
  )
  assert.equal(getReadyKnockoutMatches(bracket).length, 32)
})

test('advances winners once both feeder fixtures are complete', () => {
  const bracket = createKnockoutBracket(
    'tournament',
    [
      seed('a1', 'a', 1),
      seed('b1', 'b', 1),
      seed('a2', 'a', 2),
      seed('b2', 'b', 2),
    ],
    [],
    [],
  )
  const scheduled = {
    ...bracket,
    rounds: bracket.rounds.map((round) => ({
      ...round,
      matches: round.matches.map((match) => (
        match.status === 'ready'
          ? { ...match, status: 'scheduled', matchId: `match-${match.id}` }
          : match
      )),
    })),
  }
  const first = applyKnockoutMatchWinner(
    scheduled,
    1,
    0,
    scheduled.rounds[0].matches[0].home,
  )
  const corrected = applyKnockoutMatchWinner(
    first,
    1,
    0,
    first.rounds[0].matches[0].home,
  )
  const final = applyKnockoutMatchWinner(
    corrected,
    1,
    1,
    corrected.rounds[0].matches[1].home,
  )

  assert.equal(final.rounds[1].matches[0].status, 'ready')
  assert.equal(final.rounds[1].matches[0].home.playerId, 'a1')
  assert.equal(final.rounds[1].matches[0].away.playerId, 'b1')
  assert.equal(getReadyKnockoutMatches(final).length, 1)
})
