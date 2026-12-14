import assert from 'node:assert/strict'
import test from 'node:test'
import {
  generateRoundRobinFixtures,
  getRoundRobinFixtureDocumentId,
} from '../src/utils/tournamentFixtures.ts'

function createGroup(name, playerCount, id = name.toLowerCase()) {
  return {
    id,
    name,
    playerIds: Array.from({ length: playerCount }, (_, index) => `${id}-player-${index + 1}`),
  }
}

test('generates every unique matchup exactly once for an even group', () => {
  const { groups, fixtures, byeCount } = generateRoundRobinFixtures([
    createGroup('Group A', 4),
  ])
  const groupRounds = groups[0]?.rounds ?? []
  const appearances = new Map()
  const pairings = new Set()
  const documentIds = new Set()

  for (const fixture of fixtures) {
    assert.notEqual(fixture.homePlayerId, fixture.awayPlayerId)
    documentIds.add(getRoundRobinFixtureDocumentId('tournament-a', fixture))
    pairings.add(
      [fixture.homePlayerId, fixture.awayPlayerId].sort().join('|'),
    )
    for (const playerId of [fixture.homePlayerId, fixture.awayPlayerId]) {
      appearances.set(playerId, (appearances.get(playerId) ?? 0) + 1)
    }
  }

  assert.equal(fixtures.length, 6)
  assert.equal(pairings.size, 6)
  assert.equal(documentIds.size, fixtures.length)
  assert.equal(groupRounds.length, 3)
  assert.equal(byeCount, 0)
  assert.deepEqual([...appearances.values()], [3, 3, 3, 3])
})

test('schedules one bye per round for odd groups without inventing fixtures', () => {
  const { groups, fixtures, byeCount } = generateRoundRobinFixtures([
    createGroup('Group A', 5),
  ])
  const rounds = groups[0]?.rounds ?? []
  const byePlayers = rounds.map((round) => round.byePlayerId)

  assert.equal(fixtures.length, 10)
  assert.equal(rounds.length, 5)
  assert.equal(byeCount, 5)
  assert.ok(byePlayers.every((playerId) => playerId !== null))
  assert.equal(new Set(byePlayers).size, 5)
  assert.ok(rounds.every((round) => round.fixtures.length === 2))
})

test('supports different group sizes and prevents cross-group fixtures', () => {
  const groups = [
    createGroup('Group A', 3, 'a'),
    createGroup('Group B', 4, 'b'),
  ]
  const schedule = generateRoundRobinFixtures(groups)

  assert.equal(schedule.fixtures.length, 9)
  assert.deepEqual(
    new Set(schedule.fixtures.map((fixture) => fixture.groupId)),
    new Set(['a', 'b']),
  )
  for (const fixture of schedule.fixtures) {
    const group = groups.find((candidate) => candidate.id === fixture.groupId)
    assert.ok(group?.playerIds.includes(fixture.homePlayerId))
    assert.ok(group?.playerIds.includes(fixture.awayPlayerId))
  }
})

test('rejects participants assigned to multiple groups', () => {
  assert.throws(
    () => generateRoundRobinFixtures([
      { id: 'a', name: 'Group A', playerIds: ['shared', 'a2'] },
      { id: 'b', name: 'Group B', playerIds: ['shared', 'b2'] },
    ]),
    /exactly one group/,
  )
})

test('covers every matchup once for group sizes from two through twelve', () => {
  for (let playerCount = 2; playerCount <= 12; playerCount += 1) {
    const group = createGroup(
      'Group A',
      playerCount,
      `group-${playerCount}`,
    )
    const schedule = generateRoundRobinFixtures([group])
    const pairings = schedule.fixtures.map((fixture) =>
      [fixture.homePlayerId, fixture.awayPlayerId].sort().join('|'),
    )
    const expectedByeCount = playerCount % 2 === 0 ? 0 : playerCount

    assert.equal(
      schedule.fixtures.length,
      (playerCount * (playerCount - 1)) / 2,
    )
    assert.equal(new Set(pairings).size, pairings.length)
    assert.equal(schedule.byeCount, expectedByeCount)
  }
})

test('fixture document IDs are unique across tournaments', () => {
    const { fixtures } = generateRoundRobinFixtures([createGroup('Group A', 2)])
    const fixture = fixtures[0]

    assert.ok(fixture)
    assert.notEqual(
      getRoundRobinFixtureDocumentId('tournament-a', fixture),
      getRoundRobinFixtureDocumentId('tournament-b', fixture),
    )
})
