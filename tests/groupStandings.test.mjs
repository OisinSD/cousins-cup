import assert from 'node:assert/strict'
import test from 'node:test'
import { calculateGroupStandings } from '../src/utils/groupStandings.ts'

function group(id, playerIds) {
  return { id, name: id, playerIds }
}

function match(id, homePlayerId, awayPlayerId, home, away, status = 'completed') {
  return {
    id,
    tournamentId: 'tournament',
    groupId: 'group-a',
    stage: 'group',
    homePlayerId,
    awayPlayerId,
    homeTeamId: null,
    awayTeamId: null,
    score: home === null || away === null ? null : { home, away },
    status,
    scheduledAt: null,
    updatedAt: null,
  }
}

function byPlayer(standings) {
  return new Map(standings.map((standing) => [standing.playerId, standing]))
}

test('calculates standings from completed wins, draws, and losses only', () => {
  const standings = byPlayer(
    calculateGroupStandings(
      [group('group-a', ['p1', 'p2', 'p3'])],
      [
        match('m1', 'p1', 'p2', 3, 1),
        match('m2', 'p2', 'p3', 0, 0),
        match('m3', 'p3', 'p1', 2, 1),
        match('m4', 'p1', 'p3', 8, 0, 'in-progress'),
        match('m5', 'p2', 'p1', null, null, 'scheduled'),
      ],
    ),
  )

  assert.deepEqual(standings.get('p3'), {
    playerId: 'p3',
    groupId: 'group-a',
    position: 1,
    played: 2,
    wins: 1,
    draws: 1,
    losses: 0,
    goalsFor: 2,
    goalsAgainst: 1,
    goalDifference: 1,
    points: 4,
  })
  assert.equal(standings.get('p1')?.points, 3)
  assert.equal(standings.get('p2')?.points, 1)
})

test('uses goals scored after goal difference and shares unresolved positions', () => {
  const standings = byPlayer(
    calculateGroupStandings(
      [group('group-a', ['p1', 'p2', 'p3', 'p4'])],
      [
        match('m1', 'p1', 'p3', 2, 1),
        match('m2', 'p2', 'p4', 1, 0),
      ],
    ),
  )

  assert.equal(standings.get('p1')?.position, 1)
  assert.equal(standings.get('p2')?.position, 2)

  const tied = calculateGroupStandings(
    [group('group-a', ['a', 'b', 'c'])],
    [
      match('t1', 'a', 'b', 2, 0),
      match('t2', 'b', 'c', 2, 0),
      match('t3', 'c', 'a', 2, 0),
    ],
  )
  assert.deepEqual(tied.map((standing) => standing.position), [1, 1, 1])
})

test('recalculates from corrected results rather than accumulating standings', () => {
  const groups = [group('group-a', ['p1', 'p2'])]
  const originalResult = match('m1', 'p1', 'p2', 2, 0)
  const correctedResult = match('m1', 'p1', 'p2', 0, 3)

  const before = byPlayer(calculateGroupStandings(groups, [originalResult]))
  const after = byPlayer(calculateGroupStandings(groups, [correctedResult]))

  assert.equal(before.get('p1')?.points, 3)
  assert.equal(after.get('p1')?.points, 0)
  assert.equal(after.get('p2')?.points, 3)
})

test('calculates independent tables for each group', () => {
  const standings = calculateGroupStandings(
    [
      group('group-a', ['a1', 'a2']),
      group('group-b', ['b1', 'b2']),
    ],
    [
      match('a-match', 'a1', 'a2', 1, 0),
      {
        ...match('b-match', 'b1', 'b2', 2, 2),
        groupId: 'group-b',
      },
    ],
  )

  assert.equal(standings.find((standing) => standing.playerId === 'a1')?.points, 3)
  assert.equal(standings.find((standing) => standing.playerId === 'b1')?.points, 1)
  assert.equal(standings.find((standing) => standing.playerId === 'b2')?.points, 1)
})

test('rejects completed group matches with missing scores or invalid group membership', () => {
  assert.throws(
    () =>
      calculateGroupStandings(
        [group('group-a', ['p1', 'p2'])],
        [match('m1', 'p1', 'p2', null, null)],
      ),
    /no valid score/,
  )
  assert.throws(
    () =>
      calculateGroupStandings(
        [group('group-a', ['p1', 'p2'])],
        [match('m2', 'p1', 'p3', 1, 0)],
      ),
    /invalid group participants/,
  )
})
