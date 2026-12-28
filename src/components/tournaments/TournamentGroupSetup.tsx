import {
  Check,
  RotateCcw,
  Shuffle,
  Trash2,
  UsersRound,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { FormFeedback } from '../auth/FormFeedback'
import { Badge } from '../ui/Badge'
import { EmptyState } from '../ui/EmptyState'
import { SurfaceCard } from '../ui/SurfaceCard'
import { getAuthErrorMessage } from '../../utils/authErrors'
import {
  createTournamentGroupDefinitions,
  generateRandomTournamentGroups,
  validateTournamentGroups,
} from '../../utils/tournamentGroups'
import {
  confirmTournamentGroups,
  removeTournamentParticipant,
} from '../../services/tournamentManagementService'
import { getStorageDownloadUrl } from '../../services/storageService'
import type {
  GroupAllocationMode,
  PlayerProfile,
  TournamentArchive,
  TournamentFormat,
  TournamentGroup,
  TournamentParticipant,
} from '../../types/domain'

interface TournamentGroupSetupProps {
  archive: TournamentArchive
  canManage: boolean
  canEditRoster: boolean
  onConfirmed: () => void
}

interface StorageAsset {
  url: string | null
  error: string | null
}

type DraftAllocationMode = Exclude<GroupAllocationMode, 'single'>

export function TournamentGroupSetup({
  archive,
  ...props
}: TournamentGroupSetupProps) {
  const participantSignature = archive.participants
    .map((participant) => participant.playerId)
    .sort()
    .join('|')
  const setupKey = [
    archive.tournament.id,
    archive.tournament.format,
    participantSignature,
  ].join(':')

  return (
    <TournamentGroupSetupContent
      archive={archive}
      key={setupKey}
      {...props}
    />
  )
}

function TournamentGroupSetupContent({
  archive,
  canManage,
  canEditRoster,
  onConfirmed,
}: TournamentGroupSetupProps) {
  const [groupCount, setGroupCount] = useState(
    getInitialGroupCount(archive.participants.length, archive.tournament.format),
  )
  const [qualifiers, setQualifiers] = useState(1)
  const [allocationMode, setAllocationMode] =
    useState<DraftAllocationMode>('random')
  const [balanced, setBalanced] = useState(true)
  const [manualAssignments, setManualAssignments] = useState<Record<string, string>>({})
  const [draftGroups, setDraftGroups] = useState<TournamentGroup[] | null>(null)
  const [assetsByPath, setAssetsByPath] = useState<Map<string, StorageAsset>>(
    () => new Map(),
  )
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [busy, setBusy] = useState(false)
  const [removingPlayerId, setRemovingPlayerId] = useState('')
  const [drawRevision, setDrawRevision] = useState(0)

  const participants = useMemo(
    () =>
      archive.participants.slice().sort((first, second) =>
        (archive.playersById.get(first.playerId)?.displayName ?? '')
          .localeCompare(
            archive.playersById.get(second.playerId)?.displayName ?? '',
          ),
      ),
    [archive.participants, archive.playersById],
  )
  const maxGroupCount = Math.max(1, Math.floor(participants.length / 2))
  const groupDefinitions = createTournamentGroupDefinitions(
    Math.min(groupCount, maxGroupCount),
  )
  const hasSavedGroupSetup =
    archive.tournament.groupSetupComplete === true
    || archive.groups.length > 0
    || archive.participants.some((participant) => participant.groupId !== null)
  const isRoundRobin = archive.tournament.format === 'round-robin'
  const isKnockout = archive.tournament.format === 'knockout'
  const canGenerateGroups =
    canManage
    && ['upcoming', 'registration', 'team-selection'].includes(
      archive.tournament.status,
    )
    && archive.matches.length === 0
    && archive.standings.length === 0
  const savedGroupByPlayerId = new Map(
    archive.groups.flatMap((group) =>
      group.playerIds.map((playerId) => [playerId, group.id] as const),
    ),
  )
  const unassignedSavedParticipants = archive.participants.filter(
    (participant) => savedGroupByPlayerId.get(participant.playerId) !== participant.groupId,
  )
  const unknownGroupPlayerIds = archive.groups.flatMap((group) =>
    group.playerIds.filter(
      (playerId) => !archive.participants.some(
        (participant) => participant.playerId === playerId,
      ),
    ),
  )
  const assetErrors = [
    ...new Set(
      [...assetsByPath.values()].flatMap((asset) =>
        asset.error ? [asset.error] : [],
      ),
    ),
  ]

  useEffect(() => {
    let active = true
    const paths = new Set<string>()
    for (const participant of archive.participants) {
      const avatarPath = archive.playersById.get(participant.playerId)?.avatarPath
      if (avatarPath) paths.add(avatarPath)
      for (const teamId of participant.allocatedTeamIds) {
        const badgePath = archive.teamBadgePathsById.get(teamId)
        if (badgePath) paths.add(badgePath)
      }
      if (participant.selectedTeamId) {
        const badgePath = archive.teamBadgePathsById.get(participant.selectedTeamId)
        if (badgePath) paths.add(badgePath)
      }
    }

    void Promise.all(
      [...paths].map(async (path): Promise<[string, StorageAsset]> => {
        try {
          return [path, { url: await getStorageDownloadUrl(path), error: null }]
        } catch (assetError) {
          return [path, { url: null, error: getAuthErrorMessage(assetError) }]
        }
      }),
    ).then((assets) => {
      if (!active) return
      setAssetsByPath(new Map(assets))
    })

    return () => {
      active = false
    }
  }, [archive])

  const effectiveMode: GroupAllocationMode = isRoundRobin
    ? 'single'
    : allocationMode
  const groupCountForSetup = isRoundRobin ? 1 : Math.min(groupCount, maxGroupCount)
  const qualifiersForSetup = isRoundRobin ? null : qualifiers
  const playerIds = participants.map((participant) => participant.playerId)
  const manualGroups = groupDefinitions.map((group) => ({
    ...group,
    playerIds: playerIds.filter(
      (playerId) => manualAssignments[playerId] === group.id,
    ),
  }))
  const assignedManually = playerIds.every(
    (playerId) => Boolean(manualAssignments[playerId]),
  )
  const manualValidationError = getGroupValidationError(
    playerIds,
    manualGroups,
    balanced,
    qualifiersForSetup,
  )
  const draftValidationError = draftGroups
    ? getGroupValidationError(
        playerIds,
        draftGroups,
        balanced,
        qualifiersForSetup,
      )
    : ''
  const draftGroupIds = new Map<string, string>()
  for (const group of draftGroups ?? []) {
    for (const playerId of group.playerIds) {
      draftGroupIds.set(playerId, group.id)
    }
  }
  const participantsWithoutGroups = draftGroups
    ? playerIds.filter((playerId) => !draftGroupIds.has(playerId))
    : []
  const canConfirm =
    Boolean(draftGroups)
    && !draftValidationError
    && participantsWithoutGroups.length === 0
    && !busy
  const canStartDraw =
    participants.length >= 2
    && (effectiveMode !== 'manual' || (assignedManually && !manualValidationError))
    && !busy

  function resetDraft() {
    setDraftGroups(null)
    setManualAssignments({})
    setError('')
    setSuccess('')
  }

  async function handleRemoveParticipant(
    playerId: string,
    playerName: string,
  ) {
    if (!window.confirm(`Remove ${playerName} from this tournament roster?`)) {
      return
    }
    setRemovingPlayerId(playerId)
    setError('')
    setSuccess('')
    try {
      await removeTournamentParticipant(archive.tournament.id, playerId)
      setSuccess(`${playerName} was removed from the tournament roster.`)
      onConfirmed()
    } catch (removeError) {
      setError(getAuthErrorMessage(removeError))
    } finally {
      setRemovingPlayerId('')
    }
  }

  function handleGroupCountChange(nextGroupCount: number) {
    setGroupCount(nextGroupCount)
    setQualifiers((current) =>
      Math.min(current, Math.max(1, Math.floor(participants.length / nextGroupCount))),
    )
    setManualAssignments({})
    setDraftGroups(null)
    setError('')
  }

  function handleModeChange(mode: DraftAllocationMode) {
    setAllocationMode(mode)
    setManualAssignments({})
    setDraftGroups(null)
    setError('')
  }

  function handleGenerateGroups() {
    setError('')
    setSuccess('')
    try {
      let generatedGroups: TournamentGroup[]
      if (effectiveMode === 'single') {
        const [singleGroup] = createTournamentGroupDefinitions(1)
        if (!singleGroup) throw new Error('Could not create the round-robin group.')
        generatedGroups = [{
          ...singleGroup,
          playerIds,
        }]
      } else if (effectiveMode === 'random') {
        generatedGroups = generateRandomTournamentGroups(
          playerIds,
          groupCountForSetup,
          balanced,
        )
      } else {
        generatedGroups = manualGroups
      }
      const qualifyingPlayersPerGroup = isRoundRobin
        ? null
        : Math.min(
            qualifiers,
            Math.min(...generatedGroups.map((group) => group.playerIds.length)),
          )
      validateTournamentGroups(playerIds, generatedGroups, {
        balanced,
        qualifyingPlayersPerGroup,
      })
      if (typeof qualifyingPlayersPerGroup === 'number') {
        setQualifiers(qualifyingPlayersPerGroup)
      }
      setDraftGroups(generatedGroups)
      setDrawRevision((current) => current + 1)
    } catch (drawError) {
      setError(getAuthErrorMessage(drawError))
    }
  }

  function movePlayerToGroup(playerId: string, destinationGroupId: string) {
    if (!draftGroups) return
    const updatedGroups = draftGroups.map((group) => ({
      ...group,
      playerIds: group.playerIds.filter((id) => id !== playerId),
    }))
    const destination = updatedGroups.find(
      (group) => group.id === destinationGroupId,
    )
    if (!destination) return
    destination.playerIds = [...destination.playerIds, playerId]
    if (!isRoundRobin) {
      setQualifiers((currentQualifiers) =>
        Math.min(
          currentQualifiers,
          Math.max(
            1,
            Math.min(...updatedGroups.map((group) => group.playerIds.length)),
          ),
        ),
      )
    }
    setDraftGroups(updatedGroups)
  }

  async function handleConfirmGroups() {
    if (!draftGroups || !canConfirm) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await confirmTournamentGroups({
        tournamentId: archive.tournament.id,
        groups: draftGroups,
        allocationMode: effectiveMode,
        balanced,
        qualifyingPlayersPerGroup: qualifiersForSetup,
      })
      setSuccess('Groups and participant assignments have been saved.')
      onConfirmed()
    } catch (confirmationError) {
      setError(getAuthErrorMessage(confirmationError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="participants-heading" className="mt-4">
      <div className="mb-4">
        <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
          PLAYER AND TEAM OVERVIEW
        </p>
        <h3 className="mt-1 text-base font-semibold text-white" id="participants-heading">
          Participants
        </h3>
        <p className="mt-1 text-xs leading-5 text-muted">
          Review each player’s team allocation and selection before setting up groups.
        </p>
      </div>

      {assetErrors.length > 0 && (
        <div
          className="mb-4 rounded-xl border border-amber-300/20 bg-amber-300/[0.05] p-3 text-xs leading-5 text-amber-100"
          role="alert"
        >
          Some profile or team images could not be loaded: {assetErrors.join(' ')}
          {' '}Text and initials are shown instead.
        </div>
      )}

      {participants.length === 0 ? (
        <SurfaceCard>
          <EmptyState
            description="Add players to the tournament roster before reviewing teams or setting up groups."
            icon={UsersRound}
            title="No participants to review"
          />
        </SurfaceCard>
      ) : hasSavedGroupSetup ? (
        <SavedGroups
          archive={archive}
          groups={archive.groups}
          assetsByPath={assetsByPath}
          participants={participants}
          unassignedParticipants={unassignedSavedParticipants}
          unknownGroupPlayerCount={unknownGroupPlayerIds.length}
        />
      ) : (
        <>
          {!draftGroups ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {participants.map((participant) => (
                <ParticipantCard
                  allocationGroupId={
                    effectiveMode === 'manual'
                      ? manualAssignments[participant.playerId] ?? ''
                      : null
                  }
                  allocationGroups={
                    effectiveMode === 'manual' ? groupDefinitions : []
                  }
                  archive={archive}
                  assetsByPath={assetsByPath}
                  canRemove={canEditRoster}
                  key={participant.playerId}
                  onRemove={() =>
                    void handleRemoveParticipant(
                      participant.playerId,
                      archive.playersById.get(participant.playerId)?.displayName
                        ?? 'this player',
                    )
                  }
                  removalBusy={removingPlayerId === participant.playerId}
                  onGroupChange={(groupId) =>
                    setManualAssignments((current) => ({
                      ...current,
                      [participant.playerId]: groupId,
                    }))
                  }
                  participant={participant}
                  player={archive.playersById.get(participant.playerId)}
                  readOnly={!canGenerateGroups}
                />
              ))}
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {draftGroups.map((group, groupIndex) => (
                <SurfaceCard
                  className="overflow-hidden"
                  key={`${drawRevision}-${group.id}`}
                >
                  <div
                    className="group-draw-reveal flex items-center justify-between gap-3 border-b border-line bg-white/[0.02] px-4 py-3"
                    style={{ animationDelay: `${Math.min(groupIndex, 8) * 70}ms` }}
                  >
                    <div>
                      <p className="text-[10px] font-bold tracking-[0.14em] text-muted">
                        {isRoundRobin ? 'ROUND-ROBIN GROUP' : 'DRAW RESULT'}
                      </p>
                      <h4 className="mt-1 text-sm font-semibold text-white">
                        {group.name}
                      </h4>
                    </div>
                    <Badge tone="accent">{group.playerIds.length} players</Badge>
                  </div>
                  <div className="divide-y divide-line">
                    {group.playerIds.length > 0 ? (
                      group.playerIds.map((playerId, playerIndex) => {
                        const participant = archive.participants.find(
                          (row) => row.playerId === playerId,
                        )
                        if (!participant) return null
                        return (
                          <div
                            className="group-draw-reveal p-2"
                            key={playerId}
                            style={{
                              animationDelay: `${Math.min(groupIndex, 8) * 70 + Math.min(playerIndex, 8) * 45}ms`,
                            }}
                          >
                            <ParticipantCard
                              allocationGroupId={group.id}
                              allocationGroups={draftGroups}
                              archive={archive}
                              assetsByPath={assetsByPath}
                              compact
                              onGroupChange={(nextGroupId) =>
                                movePlayerToGroup(playerId, nextGroupId)
                              }
                              participant={participant}
                              player={archive.playersById.get(playerId)}
                              readOnly={!canGenerateGroups}
                            />
                          </div>
                        )
                      })
                    ) : (
                      <p className="p-4 text-xs text-muted">
                        No participants assigned yet.
                      </p>
                    )}
                  </div>
                </SurfaceCard>
              ))}
            </div>
          )}

          {isKnockout ? (
            <div className="mt-4 rounded-xl border border-line bg-white/[0.02] p-4 text-xs leading-5 text-muted">
              Knockout tournaments do not use groups. The participant and team
              overview is ready; group generation is not available for this format.
            </div>
          ) : !canManage ? (
            <div className="mt-4 rounded-xl border border-line bg-white/[0.02] p-4 text-xs leading-5 text-muted">
              Group configuration and confirmation are available to tournament
              administrators.
            </div>
          ) : (
            <div className="mt-6">
              <div className="mb-4">
                <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
                  GROUP CONFIGURATION
                </p>
                <h3 className="mt-1 text-base font-semibold text-white">
                  Set up the tournament groups
                </h3>
              </div>

              <SurfaceCard className="p-5 sm:p-6">
                {isRoundRobin ? (
                  <div className="rounded-xl border border-accent/20 bg-accent/[0.05] p-4 text-xs leading-5 text-muted">
                    Round-robin tournaments use one group containing every
                    participant. The fixture schedule can be generated in the
                    next phase.
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block">
                      <span className="mb-2 block text-xs font-medium text-white">
                        Number of groups
                      </span>
                      <select
                        className="auth-input min-h-11 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15"
                        disabled={Boolean(draftGroups)}
                        onChange={(event) =>
                          handleGroupCountChange(Number(event.currentTarget.value))
                        }
                        value={groupCountForSetup}
                      >
                        {Array.from({ length: maxGroupCount }, (_, index) => index + 1)
                          .map((count) => (
                            <option key={count} value={count}>
                              {count} {count === 1 ? 'group' : 'groups'}
                            </option>
                          ))}
                      </select>
                    </label>

                    <label className="block">
                      <span className="mb-2 block text-xs font-medium text-white">
                        Qualifying players per group
                      </span>
                      <select
                        className="auth-input min-h-11 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15"
                        disabled={Boolean(draftGroups)}
                        onChange={(event) => setQualifiers(Number(event.currentTarget.value))}
                        value={qualifiers}
                      >
                        {Array.from(
                          { length: Math.max(1, Math.floor(participants.length / groupCountForSetup)) },
                          (_, index) => index + 1,
                        ).map((count) => (
                          <option key={count} value={count}>
                            {count} {count === 1 ? 'player' : 'players'}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block sm:col-span-2">
                      <span className="mb-2 block text-xs font-medium text-white">
                        Group allocation
                      </span>
                      <select
                        className="auth-input min-h-11 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15"
                        disabled={Boolean(draftGroups)}
                        onChange={(event) => {
                          const mode = event.currentTarget.value
                          if (mode === 'random' || mode === 'manual') {
                            handleModeChange(mode)
                          }
                        }}
                        value={allocationMode}
                      >
                        <option value="random">Random draw</option>
                        <option value="manual">Manual assignments</option>
                      </select>
                    </label>

                    <label className="flex items-start gap-3 rounded-xl border border-line bg-white/[0.02] p-3 sm:col-span-2">
                      <input
                        checked={balanced}
                        className="mt-0.5 size-4 accent-[#d1ff65]"
                        onChange={(event) => setBalanced(event.currentTarget.checked)}
                        type="checkbox"
                      />
                      <span>
                        <span className="block text-xs font-medium text-white">
                          {allocationMode === 'random'
                            ? 'Balance group sizes automatically'
                            : 'Require balanced group sizes'}
                        </span>
                        <span className="mt-1 block text-[10px] leading-4 text-muted">
                          Groups will contain at least two players. When enabled,
                          group sizes may differ by no more than one.
                        </span>
                      </span>
                    </label>
                  </div>
                )}

                <div className="mt-5 space-y-3">
                  <FormFeedback kind="error" message={error} />
                  <FormFeedback kind="success" message={success} />
                  {effectiveMode === 'manual' && !draftGroups && (
                    <p className="text-[11px] leading-5 text-muted">
                      Assign every participant using the group selector in their
                      card. Group assignments remain editable after the draw.
                    </p>
                  )}
                  {!canGenerateGroups && (
                    <p className="rounded-lg border border-amber-300/20 bg-amber-300/[0.05] p-3 text-[11px] leading-5 text-amber-100">
                      Groups must be confirmed before fixtures or standings exist
                      and before the tournament starts.
                    </p>
                  )}
                  {draftGroups && draftValidationError && (
                    <p className="rounded-lg border border-amber-300/20 bg-amber-300/[0.05] p-3 text-[11px] leading-5 text-amber-100">
                      {draftValidationError}
                    </p>
                  )}
                  {effectiveMode === 'manual'
                    && !draftGroups
                    && assignedManually
                    && manualValidationError && (
                      <p className="rounded-lg border border-amber-300/20 bg-amber-300/[0.05] p-3 text-[11px] leading-5 text-amber-100">
                        {manualValidationError}
                      </p>
                    )}
                  <div className="flex flex-wrap gap-2">
                    {!draftGroups ? (
                      <button
                        className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
                        disabled={!canStartDraw || !canGenerateGroups}
                        onClick={handleGenerateGroups}
                        type="button"
                      >
                        <Shuffle aria-hidden="true" size={15} />
                        Generate groups
                      </button>
                    ) : (
                      <>
                        <button
                          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
                          disabled={!canConfirm}
                          onClick={() => void handleConfirmGroups()}
                          type="button"
                        >
                          <Check aria-hidden="true" size={15} />
                          {busy ? 'Saving groups…' : 'Confirm groups'}
                        </button>
                        <button
                          className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-line px-4 text-xs font-semibold text-white outline-none transition hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                          disabled={busy}
                          onClick={resetDraft}
                          type="button"
                        >
                          <RotateCcw aria-hidden="true" size={14} />
                          Start over
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </SurfaceCard>
            </div>
          )}
        </>
      )}

      {success && hasSavedGroupSetup && (
        <div className="mt-4">
          <FormFeedback kind="success" message={success} />
        </div>
      )}
    </section>
  )

}

function SavedGroups({
  archive,
  groups,
  assetsByPath,
  participants,
  unassignedParticipants,
  unknownGroupPlayerCount,
}: {
  archive: TournamentArchive
  groups: readonly TournamentGroup[]
  assetsByPath: ReadonlyMap<string, StorageAsset>
  participants: readonly TournamentParticipant[]
  unassignedParticipants: readonly TournamentParticipant[]
  unknownGroupPlayerCount: number
}) {
  if (groups.length === 0) {
    return (
      <div
        className="rounded-xl border border-red-300/20 bg-red-300/[0.05] p-4 text-xs leading-5 text-red-100"
        role="alert"
      >
        Group setup is marked as confirmed, but no group records were found.
        Contact an administrator before changing the tournament roster.
      </div>
    )
  }

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Badge tone="accent">Confirmed</Badge>
        <span className="text-xs text-muted">
          {archive.tournament.groupCount ?? groups.length} groups
          {archive.tournament.qualifyingPlayersPerGroup
            ? ` · ${archive.tournament.qualifyingPlayersPerGroup} qualifying per group`
            : ''}
        </span>
      </div>
      {(unassignedParticipants.length > 0 || unknownGroupPlayerCount > 0) && (
        <p
          className="mb-3 rounded-lg border border-amber-300/20 bg-amber-300/[0.05] p-3 text-[11px] leading-5 text-amber-100"
          role="alert"
        >
          {unassignedParticipants.length > 0 && (
            <>
              {unassignedParticipants.length} roster{' '}
              {unassignedParticipants.length === 1 ? 'player is' : 'players are'}
              {' '}not represented in the saved groups.
            </>
          )}
          {unknownGroupPlayerCount > 0 && (
            <>
              {' '}{unknownGroupPlayerCount} saved group assignment
              {unknownGroupPlayerCount === 1 ? ' refers' : 's refer'} to missing
              participant records.
            </>
          )}
        </p>
      )}
      <div className="grid gap-3 lg:grid-cols-2">
        {groups.map((group, groupIndex) => (
          <SurfaceCard className="overflow-hidden" key={group.id}>
            <div className="flex items-center justify-between gap-3 border-b border-line bg-white/[0.02] px-4 py-3">
              <div>
                <p className="text-[10px] font-bold tracking-[0.14em] text-muted">
                  GROUP
                </p>
                <h4 className="mt-1 text-sm font-semibold text-white">
                  {group.name || `Group ${groupIndex + 1}`}
                </h4>
              </div>
              <Badge>{group.playerIds.length} players</Badge>
            </div>
            <div className="divide-y divide-line">
              {group.playerIds.map((playerId) => {
                const participant = participants.find(
                  (row) => row.playerId === playerId,
                )
                if (!participant) {
                  return (
                    <p className="p-4 text-xs text-amber-100" key={playerId}>
                      Participant record unavailable ({playerId})
                    </p>
                  )
                }
                return (
                  <div className="p-2" key={playerId}>
                    <ParticipantCard
                      allocationGroupId={null}
                      allocationGroups={[]}
                      archive={archive}
                      assetsByPath={assetsByPath}
                      compact
                      onGroupChange={() => {}}
                      participant={participant}
                      player={archive.playersById.get(playerId)}
                      readOnly
                    />
                  </div>
                )
              })}
              {group.playerIds.length === 0 && (
                <p className="p-4 text-xs text-muted">No participants assigned.</p>
              )}
            </div>
          </SurfaceCard>
        ))}
      </div>
      {unassignedParticipants.length > 0 && (
        <div className="mt-4">
          <h4 className="mb-3 text-xs font-semibold text-white">
            Participants without a saved group
          </h4>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {unassignedParticipants.map((participant) => (
              <ParticipantCard
                allocationGroupId={null}
                allocationGroups={[]}
                archive={archive}
                assetsByPath={assetsByPath}
                key={participant.playerId}
                onGroupChange={() => {}}
                participant={participant}
                player={archive.playersById.get(participant.playerId)}
                readOnly
              />
            ))}
          </div>
        </div>
      )}
      {participants.length === 0 && (
        <p className="mt-3 text-xs text-muted">No tournament participants are recorded.</p>
      )}
    </>
  )
}

function ParticipantCard({
  allocationGroupId,
  allocationGroups,
  archive,
  assetsByPath,
  canRemove = false,
  compact = false,
  onGroupChange,
  onRemove,
  participant,
  player,
  removalBusy = false,
  readOnly,
}: {
  allocationGroupId: string | null
  allocationGroups: readonly TournamentGroup[]
  archive: TournamentArchive
  assetsByPath: ReadonlyMap<string, StorageAsset>
  canRemove?: boolean
  compact?: boolean
  onGroupChange: (groupId: string) => void
  onRemove?: () => void
  participant: TournamentArchive['participants'][number]
  player: PlayerProfile | undefined
  removalBusy?: boolean
  readOnly: boolean
}) {
  const displayName = player?.displayName ?? 'Player details unavailable'
  const groupName = participant.groupId
    ? archive.groups.find((group) => group.id === participant.groupId)?.name
      ?? participant.groupId
    : null

  return (
    <article
      className={`rounded-xl border border-line bg-ink-950/30 ${compact ? 'p-3' : 'p-4'}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <PlayerAvatar
          assetsByPath={assetsByPath}
          displayName={displayName}
          path={player?.avatarPath ?? null}
        />
        <div className="min-w-0 flex-1">
          {player ? (
            <Link
              className="block truncate text-xs font-semibold text-white hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              to={`/players/${player.id}`}
            >
              {displayName}
            </Link>
          ) : (
            <p className="truncate text-xs font-semibold text-white">{displayName}</p>
          )}
          <p className="mt-0.5 truncate text-[10px] text-muted">
            {player ? `@${player.username}` : `ID ${participant.playerId}`}
          </p>
        </div>
        {groupName && <Badge>{groupName}</Badge>}
        {allocationGroupId && (
          <Badge tone="accent">
            {allocationGroups.find((group) => group.id === allocationGroupId)?.name
              ?? 'Assigned'}
          </Badge>
        )}
        {canRemove && (
          <button
            aria-label={`Remove ${displayName} from tournament`}
            className="grid size-8 shrink-0 place-items-center rounded-lg border border-line text-muted outline-none transition hover:border-red-300/30 hover:text-red-200 focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
            disabled={removalBusy}
            onClick={onRemove}
            type="button"
          >
            <Trash2 aria-hidden="true" size={14} />
          </button>
        )}
      </div>

      <div className="mt-3 space-y-2 border-t border-line pt-3">
        <div>
          <p className="mb-1.5 text-[9px] font-bold tracking-[0.12em] text-muted">
            ALLOCATED TEAMS
          </p>
          {participant.allocatedTeamIds.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {participant.allocatedTeamIds.map((teamId) => (
                <TeamChip
                  assetsByPath={assetsByPath}
                  key={teamId}
                  name={archive.teamNamesById.get(teamId) ?? 'Team details unavailable'}
                  path={archive.teamBadgePathsById.get(teamId) ?? null}
                />
              ))}
            </div>
          ) : (
            <p className="text-[10px] text-muted">No team allocation recorded</p>
          )}
        </div>
        <div>
          <p className="mb-1.5 text-[9px] font-bold tracking-[0.12em] text-muted">
            SELECTED TEAM
          </p>
          {participant.selectedTeamName ? (
          <TeamChip
            assetsByPath={assetsByPath}
            name={participant.selectedTeamName}
            path={null}
            selected
          />
        ) : participant.selectedTeamId ? (
          <TeamChip
            assetsByPath={assetsByPath}
            name={
              archive.teamNamesById.get(participant.selectedTeamId)
              ?? 'Team details unavailable'
            }
            path={
              archive.teamBadgePathsById.get(participant.selectedTeamId)
              ?? null
            }
            selected
          />
        ) : (
            <p className="text-[10px] text-muted">
              {participant.allocatedTeamIds.length > 0
                ? 'Team selection pending'
                : 'No team selected'}
            </p>
          )}
        </div>
      </div>

      {!readOnly && allocationGroups.length > 0 && (
        <label className="mt-3 block border-t border-line pt-3">
          <span className="mb-1.5 block text-[9px] font-bold tracking-[0.12em] text-muted">
            MANUAL GROUP ASSIGNMENT
          </span>
          <select
            className="auth-input min-h-9 w-full rounded-lg border border-line bg-ink-950/70 px-2.5 text-xs text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15"
            onChange={(event) => onGroupChange(event.currentTarget.value)}
            value={allocationGroupId ?? ''}
          >
            <option value="">Unassigned</option>
            {allocationGroups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
        </label>
      )}
    </article>
  )
}

function PlayerAvatar({
  assetsByPath,
  displayName,
  path,
}: {
  assetsByPath: ReadonlyMap<string, StorageAsset>
  displayName: string
  path: string | null
}) {
  const assetUrl = path ? assetsByPath.get(path)?.url : null
  const [failedUrl, setFailedUrl] = useState('')
  return (
    <span
      className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl border border-line bg-panel-raised text-xs font-semibold text-accent"
      title={failedUrl === assetUrl && assetUrl ? 'Profile image could not be displayed' : undefined}
    >
      {assetUrl && failedUrl !== assetUrl ? (
        <img
          alt={`${displayName} profile`}
          className="size-full object-cover"
          onError={() => setFailedUrl(assetUrl)}
          src={assetUrl}
        />
      ) : (
        getInitials(displayName)
      )}
    </span>
  )
}

function TeamChip({
  assetsByPath,
  name,
  path,
  selected = false,
}: {
  assetsByPath: ReadonlyMap<string, StorageAsset>
  name: string
  path: string | null
  selected?: boolean
}) {
  const assetUrl = path ? assetsByPath.get(path)?.url : null
  const [failedUrl, setFailedUrl] = useState('')
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-lg border px-2 py-1 ${
        selected
          ? 'border-accent/30 bg-accent/[0.06] text-white'
          : 'border-line bg-white/[0.02] text-muted'
      }`}
      title={failedUrl === assetUrl && assetUrl ? 'Team badge could not be displayed' : undefined}
    >
      <span className="grid size-5 shrink-0 place-items-center overflow-hidden rounded bg-panel-raised text-[8px] font-bold text-accent">
        {assetUrl && failedUrl !== assetUrl ? (
          <img
            alt=""
            className="size-full object-contain"
            onError={() => setFailedUrl(assetUrl)}
            src={assetUrl}
          />
        ) : (
          getInitials(name)
        )}
      </span>
      <span className="truncate text-[10px] font-medium">{name}</span>
    </span>
  )
}

function getGroupValidationError(
  participantIds: readonly string[],
  groups: readonly TournamentGroup[],
  balanced: boolean,
  qualifyingPlayersPerGroup: number | null,
): string {
  try {
    validateTournamentGroups(participantIds, groups, {
      balanced,
      qualifyingPlayersPerGroup,
    })
    return ''
  } catch (validationError) {
    return getAuthErrorMessage(validationError)
  }
}

function getInitialGroupCount(
  participantCount: number,
  format: TournamentFormat,
): number {
  if (format === 'round-robin') return 1
  return Math.min(2, Math.max(1, Math.floor(participantCount / 2)))
}

function getInitials(value: string): string {
  const words = value.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  return words.slice(0, 2).map((word) => word[0]?.toUpperCase() ?? '').join('')
}
