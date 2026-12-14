import type {
  KnockoutBracket,
  KnockoutBracketMatch,
  KnockoutBracketRound,
  KnockoutEntrantSlot,
  KnockoutSeed,
  QualificationCutoffTie,
  QualificationPlayoff,
  Standing,
  TournamentGroup,
  MatchStage,
} from '../types/domain'

export function getQualificationCutoffTies(
  groups: readonly TournamentGroup[],
  standings: readonly Standing[],
  qualifiersPerGroup: number,
): QualificationCutoffTie[] {
  const ties: QualificationCutoffTie[] = []
  for (const group of groups) {
    const rows = standings
      .filter((standing) => standing.groupId === group.id)
      .slice()
      .sort((first, second) =>
        (first.position ?? Number.MAX_SAFE_INTEGER)
        - (second.position ?? Number.MAX_SAFE_INTEGER),
      )
    if (
      !Number.isInteger(qualifiersPerGroup)
      || qualifiersPerGroup < 1
      || qualifiersPerGroup > rows.length
    ) {
      throw new Error(`Group "${group.name}" has an invalid qualifier count.`)
    }

    const cutoff = rows[qualifiersPerGroup - 1]
    if (!cutoff || cutoff.position === null) {
      throw new Error(`Group "${group.name}" has no valid qualifying position.`)
    }
    const cutoffPosition = cutoff.position
    const candidates = rows.filter(
      (standing) => standing.position === cutoffPosition,
    )
    const positionsAbove = rows.filter(
      (standing) =>
        standing.position !== null && standing.position < cutoffPosition,
    ).length
    const requiredAdvancers = qualifiersPerGroup - positionsAbove
    if (candidates.length <= requiredAdvancers) continue

    ties.push({
      groupId: group.id,
      groupName: group.name,
      position: cutoffPosition,
      requiredAdvancers,
      candidatePlayerIds: candidates
        .map((standing) => standing.playerId)
        .sort((first, second) => first.localeCompare(second)),
      selectedPlayerIds: null,
      playoffMatchId: null,
    })
  }
  return ties
}

export function getKnockoutSeeds(input: {
  groups: readonly TournamentGroup[]
  standings: readonly Standing[]
  qualifiersPerGroup: number
  teamIdsByPlayerId: ReadonlyMap<string, string | null>
  cutoffTies: readonly QualificationCutoffTie[]
  qualificationPlayoffs: readonly QualificationPlayoff[]
}): KnockoutSeed[] {
  const pool = createQualificationPool(
    input.groups,
    input.standings,
    input.teamIdsByPlayerId,
  )
  return selectKnockoutSeeds(
    pool,
    input.qualifiersPerGroup,
    input.cutoffTies,
    input.qualificationPlayoffs,
  )
}

export function createQualificationPool(
  groups: readonly TournamentGroup[],
  standings: readonly Standing[],
  teamIdsByPlayerId: ReadonlyMap<string, string | null>,
): KnockoutSeed[] {
  const pool: KnockoutSeed[] = []
  for (const group of groups) {
    for (const standing of standings) {
      if (standing.groupId !== group.id) continue
      pool.push(toSeed(group, standing, teamIdsByPlayerId))
    }
  }
  return pool.sort(compareSeeds)
}

export function selectKnockoutSeeds(
  pool: readonly KnockoutSeed[],
  qualifiersPerGroup: number,
  cutoffTies: readonly QualificationCutoffTie[],
  qualificationPlayoffs: readonly QualificationPlayoff[],
): KnockoutSeed[] {
  const seeds: KnockoutSeed[] = []
  const groupIds = [...new Set(pool.map((seed) => seed.groupId))]
  for (const groupId of groupIds) {
    const rows = pool
      .filter((seed) => seed.groupId === groupId)
      .slice()
      .sort((first, second) => first.groupPosition - second.groupPosition)
    const groupName = rows[0]?.groupName ?? groupId
    const cutoffTie = cutoffTies.find((tie) => tie.groupId === groupId)
    if (cutoffTie) {
      const higherRows = rows.filter(
        (seed) => seed.groupPosition < cutoffTie.position,
      )
      seeds.push(...higherRows)

      const playoff = qualificationPlayoffs.find(
        (item) => item.groupId === groupId,
      )
      const advancingPlayerIds =
        cutoffTie.selectedPlayerIds ?? (playoff?.winnerId ? [playoff.winnerId] : null)
      if (!advancingPlayerIds) {
        throw new Error(`Qualification for ${groupName} is still unresolved.`)
      }
      if (advancingPlayerIds.length !== cutoffTie.requiredAdvancers) {
        throw new Error(`Choose ${cutoffTie.requiredAdvancers} qualifiers from ${groupName}.`)
      }
      const candidateIds = new Set(cutoffTie.candidatePlayerIds)
      if (advancingPlayerIds.some((playerId) => !candidateIds.has(playerId))) {
        throw new Error(`The selected qualifiers for ${groupName} are invalid.`)
      }
      for (const playerId of advancingPlayerIds) {
        const seed = rows.find((item) => item.playerId === playerId)
        if (!seed) {
          throw new Error(`A selected qualifier from ${groupName} is not in the group.`)
        }
        seeds.push(seed)
      }
      continue
    }

    for (const seed of rows) {
      if (seed.groupPosition <= qualifiersPerGroup) {
        seeds.push(seed)
      }
    }
  }

  if (seeds.length < 2) {
    throw new Error('At least two players must qualify for the knockout stage.')
  }
  return seeds.sort(compareSeeds)
}

function toSeed(
  group: TournamentGroup,
  standing: Standing,
  teamIdsByPlayerId: ReadonlyMap<string, string | null>,
): KnockoutSeed {
  return {
    playerId: standing.playerId,
    teamId: teamIdsByPlayerId.get(standing.playerId) ?? null,
    groupId: group.id,
    groupName: group.name,
    groupPosition: standing.position ?? Number.MAX_SAFE_INTEGER,
    points: standing.points,
    goalDifference: standing.goalDifference,
    goalsFor: standing.goalsFor,
  }
}

function compareSeeds(first: KnockoutSeed, second: KnockoutSeed): number {
  return (
    first.groupPosition - second.groupPosition
    || second.points - first.points
    || second.goalDifference - first.goalDifference
    || second.goalsFor - first.goalsFor
    || first.groupName.localeCompare(second.groupName, undefined, { numeric: true })
    || first.playerId.localeCompare(second.playerId)
  )
}

export function getBracketSeedOrder(bracketSize: number): number[] {
  if (
    !Number.isInteger(bracketSize)
    || bracketSize < 2
    || bracketSize > 1024
    || (bracketSize & (bracketSize - 1)) !== 0
  ) {
    throw new Error('Knockout brackets must contain a power of two from 2 to 1024.')
  }
  let seeds = [1, 2]
  while (seeds.length < bracketSize) {
    const nextSize = seeds.length * 2
    seeds = seeds.flatMap((seed) => [seed, nextSize + 1 - seed])
  }
  return seeds
}

export function createKnockoutBracket(
  tournamentId: string,
  seeds: readonly KnockoutSeed[],
  cutoffTies: readonly QualificationCutoffTie[],
  qualificationPlayoffs: readonly QualificationPlayoff[],
  qualificationPool: readonly KnockoutSeed[] = seeds,
): KnockoutBracket {
  if (seeds.length < 2) {
    throw new Error('At least two players must qualify for the knockout stage.')
  }
  const bracketSize = 2 ** Math.ceil(Math.log2(seeds.length))
  if (bracketSize > 1024) {
    throw new Error('Knockout brackets currently support up to 1024 qualifiers.')
  }
  const seedOrder = getBracketSeedOrder(bracketSize)
  const seedSlots = seedOrder.map((seed) =>
    seed <= seeds.length ? seeds[seed - 1] ?? null : null,
  )
  minimizeGroupRematches(seedSlots)

  const stages = getBracketRoundStages(bracketSize)
  const rounds: KnockoutBracketRound[] = stages.map((stage, roundIndex) => {
    const round = roundIndex + 1
    const matchCount = bracketSize / 2 ** round
    const matches = Array.from({ length: matchCount }, (_, position) => {
      const isOpeningRound = round === 1
      return {
        id: `r${round}-m${position}`,
        round,
        position,
        stage,
        home: isOpeningRound
          ? toResolvedSlot(seedSlots[position * 2] ?? null)
          : emptySlot(),
        away: isOpeningRound
          ? toResolvedSlot(seedSlots[position * 2 + 1] ?? null)
          : emptySlot(),
        matchId: null,
        winnerId: null,
        status: 'pending' as const,
        nextMatchId:
          round < stages.length
            ? `r${round + 1}-m${Math.floor(position / 2)}`
            : null,
        nextSlot:
          round < stages.length
            ? position % 2 === 0
              ? 'home' as const
              : 'away' as const
            : null,
      }
    })
    return { round, stage, matches }
  })

  const bracket: KnockoutBracket = {
    tournamentId,
    status: 'in-progress',
    cutoffTies,
    qualificationPlayoffs,
    qualificationPool,
    rounds,
  }
  return resolveReadyBracketNodes(bracket)
}

function minimizeGroupRematches(slots: Array<KnockoutSeed | null>) {
  const rematchCount = () => {
    let count = 0
    for (let index = 0; index < slots.length; index += 2) {
      const first = slots[index]
      const second = slots[index + 1]
      if (first && second && first.groupId === second.groupId) count += 1
    }
    return count
  }

  let currentCount = rematchCount()
  for (let firstIndex = 0; firstIndex < slots.length; firstIndex += 2) {
    const first = slots[firstIndex]
    const opponent = slots[firstIndex + 1]
    if (!first || !opponent || first.groupId !== opponent.groupId) continue

    let bestSwap: number | null = null
    for (let candidateIndex = 0; candidateIndex < slots.length; candidateIndex += 1) {
      if (candidateIndex === firstIndex + 1) continue
      const candidate = slots[candidateIndex]
      if (
        !candidate
        || candidate.groupPosition !== opponent.groupPosition
        || candidate.groupId === first.groupId
      ) {
        continue
      }
      slots[firstIndex + 1] = candidate
      slots[candidateIndex] = opponent
      const candidateCount = rematchCount()
      slots[firstIndex + 1] = opponent
      slots[candidateIndex] = candidate
      if (candidateCount < currentCount) {
        currentCount = candidateCount
        bestSwap = candidateIndex
      }
    }
    if (bestSwap !== null) {
      const candidate = slots[bestSwap]
      slots[bestSwap] = opponent
      slots[firstIndex + 1] = candidate ?? null
    }
  }
}

function getBracketRoundStages(bracketSize: number): MatchStage[] {
  const stages: MatchStage[] = []
  for (
    let playersInRound = bracketSize;
    playersInRound >= 2;
    playersInRound /= 2
  ) {
    const stage = stageForPlayerCount(playersInRound)
    if (!stage) {
      throw new Error(`Knockout round size ${playersInRound} is not supported.`)
    }
    stages.push(stage)
  }
  return stages
}

function stageForPlayerCount(playerCount: number): MatchStage | null {
  const stageByPlayerCount: Partial<Record<number, MatchStage>> = {
    2: 'final',
    4: 'semi-final',
    8: 'quarter-final',
    16: 'round-of-16',
    32: 'round-of-32',
    64: 'round-of-64',
    128: 'round-of-128',
    256: 'round-of-256',
    512: 'round-of-512',
    1024: 'round-of-1024',
  }
  return stageByPlayerCount[playerCount] ?? null
}

function toResolvedSlot(seed: KnockoutSeed | null): KnockoutEntrantSlot {
  return {
    playerId: seed?.playerId ?? null,
    teamId: seed?.teamId ?? null,
    resolved: true,
  }
}

function emptySlot(): KnockoutEntrantSlot {
  return { playerId: null, teamId: null, resolved: false }
}

export function resolveReadyBracketNodes(
  input: KnockoutBracket,
): KnockoutBracket {
  const rounds = input.rounds.map((round) => ({
    ...round,
    matches: round.matches.map((match) => ({ ...match, home: { ...match.home }, away: { ...match.away } })),
  }))

  for (let roundIndex = 0; roundIndex < rounds.length; roundIndex += 1) {
    const round = rounds[roundIndex]
    if (!round) continue
    for (let matchIndex = 0; matchIndex < round.matches.length; matchIndex += 1) {
      const match = round.matches[matchIndex]
      if (!match || match.status === 'completed') continue
      settleBracketMatch(rounds, roundIndex, match)
    }
  }

  return { ...input, rounds }
}

export function applyKnockoutMatchWinner(
  input: KnockoutBracket,
  roundNumber: number,
  matchPosition: number,
  winner: KnockoutEntrantSlot,
): KnockoutBracket {
  const rounds = input.rounds.map((round) => ({
    ...round,
    matches: round.matches.map((match) => ({ ...match, home: { ...match.home }, away: { ...match.away } })),
  }))
  const roundIndex = rounds.findIndex((round) => round.round === roundNumber)
  const round = rounds[roundIndex]
  const match = round?.matches[matchPosition]
  if (
    !round
    || !match
    || (match.status !== 'scheduled' && match.status !== 'completed')
  ) {
    throw new Error('This knockout fixture is not scheduled in the bracket.')
  }
  if (
    !winner.playerId
    || ![match.home.playerId, match.away.playerId].includes(winner.playerId)
  ) {
    throw new Error('The advancing player is not part of this knockout fixture.')
  }

  match.status = 'completed'
  match.winnerId = winner.playerId
  if (match.nextMatchId) {
    const nextRound = rounds[roundIndex + 1]
    const nextMatch = nextRound?.matches.find(
      (item) => item.id === match.nextMatchId,
    )
    if (!nextMatch || !match.nextSlot) {
      throw new Error('The next knockout fixture could not be found.')
    }
    nextMatch[match.nextSlot] = { ...winner, resolved: true }
    settleBracketMatch(rounds, roundIndex + 1, nextMatch)
  }

  return {
    ...input,
    status: match.nextMatchId ? 'in-progress' : 'completed',
    rounds,
  }
}

function settleBracketMatch(
  rounds: KnockoutBracketRound[],
  roundIndex: number,
  match: KnockoutBracketMatch,
) {
  if (!match.home.resolved || !match.away.resolved) {
    match.status = 'pending'
    return
  }
  if (match.home.playerId && match.away.playerId) {
    if (match.status !== 'scheduled' && match.status !== 'completed') {
      match.status = 'ready'
    }
    return
  }

  const advancingSlot = match.home.playerId ? match.home : match.away
  if (advancingSlot.playerId) {
    match.status = 'bye'
    match.winnerId = advancingSlot.playerId
  } else {
    match.status = 'empty'
    match.winnerId = null
  }

  if (match.nextMatchId) {
    const nextRound = rounds[roundIndex + 1]
    const nextMatch = nextRound?.matches.find(
      (item) => item.id === match.nextMatchId,
    )
    if (!nextRound || !nextMatch || !match.nextSlot) {
      throw new Error('The next knockout fixture could not be found.')
    }
    nextMatch[match.nextSlot] = advancingSlot.playerId
      ? { ...advancingSlot, resolved: true }
      : { playerId: null, teamId: null, resolved: true }
    settleBracketMatch(rounds, roundIndex + 1, nextMatch)
  }
}

export function getReadyKnockoutMatches(
  bracket: KnockoutBracket,
): KnockoutBracketMatch[] {
  return bracket.rounds.flatMap((round) =>
    round.matches.filter((match) => match.status === 'ready'),
  )
}
