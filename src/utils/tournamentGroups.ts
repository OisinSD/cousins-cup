import type { TournamentGroup } from '../types/domain'

export function createTournamentGroupDefinitions(
  groupCount: number,
): TournamentGroup[] {
  if (!Number.isInteger(groupCount) || groupCount < 1) {
    throw new Error('Choose at least one group.')
  }

  return Array.from({ length: groupCount }, (_, index) => {
    const name = getGroupName(index)
    return {
      id: `group-${name.toLowerCase()}`,
      name: `Group ${name}`,
      playerIds: [],
    }
  })
}

export function generateRandomTournamentGroups(
  participantIds: readonly string[],
  groupCount: number,
  balanced: boolean,
  random: () => number = Math.random,
): TournamentGroup[] {
  validateGroupCount(participantIds, groupCount)
  const shuffledIds = shuffle([...participantIds], random)
  const groups = createTournamentGroupDefinitions(groupCount)
  const assignedPlayerIds = groups.map(() => [] as string[])

  if (balanced) {
    shuffledIds.forEach((playerId, index) => {
      assignedPlayerIds[index % groupCount]?.push(playerId)
    })
  } else {
    const minimumPlayersPerGroup = 2
    for (let groupIndex = 0; groupIndex < groupCount; groupIndex += 1) {
      assignedPlayerIds[groupIndex]?.push(
        shuffledIds[groupIndex * minimumPlayersPerGroup]!,
        shuffledIds[groupIndex * minimumPlayersPerGroup + 1]!,
      )
    }

    for (const playerId of shuffledIds.slice(groupCount * minimumPlayersPerGroup)) {
      const groupIndex = getRandomIndex(groupCount, random)
      assignedPlayerIds[groupIndex]?.push(playerId)
    }
  }

  return groups.map((group, index) => ({
    ...group,
    playerIds: assignedPlayerIds[index] ?? [],
  }))
}

export function validateTournamentGroups(
  participantIds: readonly string[],
  groups: readonly TournamentGroup[],
  options: {
    balanced: boolean
    qualifyingPlayersPerGroup: number | null
  },
): void {
  const expectedPlayerIds = new Set(participantIds)
  if (expectedPlayerIds.size !== participantIds.length) {
    throw new Error('The tournament roster contains duplicate participants.')
  }
  if (participantIds.length < 2) {
    throw new Error('Add at least two participants before generating groups.')
  }
  if (groups.length < 1 || groups.length > Math.floor(participantIds.length / 2)) {
    throw new Error('Each group must contain at least two participants.')
  }

  const groupIds = new Set<string>()
  const assignedPlayerIds = new Set<string>()
  const groupSizes: number[] = []
  for (const group of groups) {
    if (!group.id.trim() || !group.name.trim() || groupIds.has(group.id)) {
      throw new Error('Every group must have a unique ID and name.')
    }
    groupIds.add(group.id)
    if (group.playerIds.length < 2) {
      throw new Error(`${group.name} must contain at least two participants.`)
    }

    for (const playerId of group.playerIds) {
      if (!expectedPlayerIds.has(playerId)) {
        throw new Error('A group contains someone who is not on the tournament roster.')
      }
      if (assignedPlayerIds.has(playerId)) {
        throw new Error('Each participant can only be assigned to one group.')
      }
      assignedPlayerIds.add(playerId)
    }
    groupSizes.push(group.playerIds.length)
  }

  if (assignedPlayerIds.size !== expectedPlayerIds.size) {
    throw new Error('Assign every tournament participant to exactly one group.')
  }
  if (
    options.balanced
    && Math.max(...groupSizes) - Math.min(...groupSizes) > 1
  ) {
    throw new Error('Balanced groups may differ in size by no more than one player.')
  }
  if (options.qualifyingPlayersPerGroup !== null) {
    if (
      !Number.isInteger(options.qualifyingPlayersPerGroup)
      || options.qualifyingPlayersPerGroup < 1
      || options.qualifyingPlayersPerGroup > Math.min(...groupSizes)
    ) {
      throw new Error(
        'Each group must have enough participants for the selected number of qualifiers.',
      )
    }
  }
}

function validateGroupCount(
  participantIds: readonly string[],
  groupCount: number,
) {
  if (new Set(participantIds).size !== participantIds.length) {
    throw new Error('The tournament roster contains duplicate participants.')
  }
  if (participantIds.length < 2) {
    throw new Error('Add at least two participants before generating groups.')
  }
  if (
    !Number.isInteger(groupCount)
    || groupCount < 1
    || groupCount > Math.floor(participantIds.length / 2)
  ) {
    throw new Error('Each group must contain at least two participants.')
  }
}

function shuffle(values: string[], random: () => number): string[] {
  for (let index = values.length - 1; index > 0; index -= 1) {
    const swapIndex = getRandomIndex(index + 1, random)
    ;[values[index], values[swapIndex]] = [values[swapIndex]!, values[index]!]
  }
  return values
}

function getRandomIndex(length: number, random: () => number): number {
  const value = random()
  if (!Number.isFinite(value) || value < 0 || value >= 1) {
    throw new Error('The group draw received an invalid random value.')
  }
  return Math.floor(value * length)
}

function getGroupName(index: number): string {
  let value = index + 1
  let name = ''
  while (value > 0) {
    value -= 1
    name = String.fromCharCode(65 + (value % 26)) + name
    value = Math.floor(value / 26)
  }
  return name
}
