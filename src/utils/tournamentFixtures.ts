import type { TournamentGroup } from '../types/domain'

export interface GeneratedGroupFixture {
  groupId: string
  roundNumber: number
  homePlayerId: string
  awayPlayerId: string
}

export interface GeneratedFixtureRound {
  groupId: string
  groupName: string
  roundNumber: number
  fixtures: readonly GeneratedGroupFixture[]
  byePlayerId: string | null
}

export interface GeneratedGroupSchedule {
  groupId: string
  groupName: string
  rounds: readonly GeneratedFixtureRound[]
}

export interface RoundRobinSchedule {
  groups: readonly GeneratedGroupSchedule[]
  fixtures: readonly GeneratedGroupFixture[]
  byeCount: number
}

export function generateRoundRobinFixtures(
  groups: readonly TournamentGroup[],
): RoundRobinSchedule {
  if (groups.length === 0) {
    throw new Error('Confirm at least one group before generating fixtures.')
  }

  const groupIds = new Set<string>()
  const participantIds = new Set<string>()
  const groupSchedules: GeneratedGroupSchedule[] = []
  const allFixtures: GeneratedGroupFixture[] = []
  let byeCount = 0

  const orderedGroups = groups.slice().sort(
    (first, second) =>
      first.name.localeCompare(second.name) || first.id.localeCompare(second.id),
  )

  for (const group of orderedGroups) {
    if (
      !group.id.trim()
      || !group.name.trim()
      || groupIds.has(group.id)
      || !Array.isArray(group.playerIds)
    ) {
      throw new Error('Every confirmed group must have a unique ID and name.')
    }
    groupIds.add(group.id)

    if (group.playerIds.length < 2) {
      throw new Error(`${group.name} must contain at least two participants.`)
    }

    const playersInGroup = new Set<string>()
    for (const playerId of group.playerIds) {
      if (typeof playerId !== 'string' || !playerId.trim()) {
        throw new Error(`${group.name} contains an invalid participant ID.`)
      }
      if (playersInGroup.has(playerId) || participantIds.has(playerId)) {
        throw new Error('Each participant must belong to exactly one group.')
      }
      playersInGroup.add(playerId)
      participantIds.add(playerId)
    }

    const rotation: (string | null)[] = [...group.playerIds]
    if (rotation.length % 2 !== 0) rotation.push(null)
    const roundCount = rotation.length - 1
    const rounds: GeneratedFixtureRound[] = []

    for (let roundIndex = 0; roundIndex < roundCount; roundIndex += 1) {
      const roundFixtures: GeneratedGroupFixture[] = []
      let byePlayerId: string | null = null

      for (let slot = 0; slot < rotation.length / 2; slot += 1) {
        const firstPlayerId = rotation[slot]
        const secondPlayerId = rotation[rotation.length - 1 - slot]
        if (firstPlayerId === undefined || secondPlayerId === undefined) {
          throw new Error('Could not generate the round-robin fixtures.')
        }
        if (firstPlayerId === null || secondPlayerId === null) {
          byePlayerId = firstPlayerId ?? secondPlayerId
          continue
        }

        const swapSides = (roundIndex + slot) % 2 === 1
        roundFixtures.push({
          groupId: group.id,
          roundNumber: roundIndex + 1,
          homePlayerId: swapSides ? secondPlayerId : firstPlayerId,
          awayPlayerId: swapSides ? firstPlayerId : secondPlayerId,
        })
      }

      if (byePlayerId) byeCount += 1
      rounds.push({
        groupId: group.id,
        groupName: group.name,
        roundNumber: roundIndex + 1,
        fixtures: roundFixtures,
        byePlayerId,
      })

      const fixedPlayerId = rotation[0]
      const rotatingPlayers = rotation.slice(1)
      const lastRotatingPlayer = rotatingPlayers.pop()
      if (fixedPlayerId === undefined || lastRotatingPlayer === undefined) {
        throw new Error('Could not generate the round-robin rotation.')
      }
      rotation.splice(
        0,
        rotation.length,
        fixedPlayerId,
        lastRotatingPlayer,
        ...rotatingPlayers,
      )
    }

    const expectedFixtureCount = (group.playerIds.length * (group.playerIds.length - 1)) / 2
    const generatedFixtureCount = rounds.reduce(
      (count, round) => count + round.fixtures.length,
      0,
    )
    if (generatedFixtureCount !== expectedFixtureCount) {
      throw new Error(`${group.name} did not produce every required fixture.`)
    }

    groupSchedules.push({
      groupId: group.id,
      groupName: group.name,
      rounds,
    })
    allFixtures.push(...rounds.flatMap((round) => round.fixtures))
  }

  const fixtureKeys = new Set<string>()
  for (const fixture of allFixtures) {
    const players = [fixture.homePlayerId, fixture.awayPlayerId].sort()
    const key = `${fixture.groupId}\u0000${players[0]}\u0000${players[1]}`
    if (players[0] === players[1] || fixtureKeys.has(key)) {
      throw new Error('The fixture schedule contains a duplicate matchup.')
    }
    fixtureKeys.add(key)
  }

  return {
    groups: groupSchedules,
    fixtures: allFixtures,
    byeCount,
  }
}

export function getRoundRobinFixtureKey(
  fixture: GeneratedGroupFixture,
): string {
  return getEncodedDocumentIdParts([
    fixture.groupId,
    fixture.homePlayerId,
    fixture.awayPlayerId,
  ])
}

export function getRoundRobinFixtureDocumentId(
  tournamentId: string,
  fixture: GeneratedGroupFixture,
): string {
  return `rr_${getEncodedDocumentIdParts([tournamentId])}_${getRoundRobinFixtureKey(fixture)}`
}

function getEncodedDocumentIdParts(values: readonly string[]): string {
  return values
    .map((value) => {
      const encodedValue = encodeURIComponent(value)
      return `${encodedValue.length}_${encodedValue}`
    })
    .join('_')
}
