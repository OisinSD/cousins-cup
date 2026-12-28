import {
  CalendarPlus,
  Check,
  ChevronDown,
  Goal,
  Play,
  RotateCcw,
  Shuffle,
  TimerOff,
} from 'lucide-react'
import { useMemo, useState, type FormEvent, type MouseEvent } from 'react'
import { AuthTextField } from '../auth/AuthTextField'
import { FormFeedback } from '../auth/FormFeedback'
import { MatchRow } from '../data/MatchRow'
import { EmptyState } from '../ui/EmptyState'
import { SurfaceCard } from '../ui/SurfaceCard'
import {
  completeTournament,
  generateTournamentFixtures,
  rescheduleTournamentMatch,
  saveTournamentMatchResult,
  scheduleTournamentMatch,
  updateTournamentMatchScore,
  updateTournamentMatchStatus,
} from '../../services/matchManagementService'
import type {
  Match,
  MatchStage,
  MatchStatus,
  PlayerProfile,
  TournamentArchive,
  TournamentGroup,
  TournamentParticipant,
} from '../../types/domain'
import { getAuthErrorMessage } from '../../utils/authErrors'
import {
  formatMatchStage,
  formatMatchStatus,
  formatShortDateTime,
} from '../../utils/competitionFormat'
import {
  generateRoundRobinFixtures,
  getRoundRobinFixtureKey,
  type RoundRobinSchedule,
} from '../../utils/tournamentFixtures'

const stages: readonly MatchStage[] = [
  'group',
  'qualification-playoff',
  'round-of-1024',
  'round-of-512',
  'round-of-256',
  'round-of-128',
  'round-of-64',
  'round-of-32',
  'round-of-16',
  'quarter-final',
  'semi-final',
  'third-place',
  'final',
]

const stageLabels: Record<MatchStage, string> = {
  group: 'Group stage',
  'qualification-playoff': 'Qualification playoff',
  'round-of-1024': 'Round of 1024',
  'round-of-512': 'Round of 512',
  'round-of-256': 'Round of 256',
  'round-of-128': 'Round of 128',
  'round-of-64': 'Round of 64',
  'round-of-32': 'Round of 32',
  'round-of-16': 'Round of 16',
  'quarter-final': 'Quarter-final',
  'semi-final': 'Semi-final',
  'third-place': 'Third-place match',
  final: 'Final',
}

const matchStatuses: readonly MatchStatus[] = [
  'scheduled',
  'in-progress',
  'completed',
  'postponed',
]

interface MatchSection {
  key: string
  title: string
  stage: MatchStage
  groupName: string | null
  roundNumber: number | null
  matches: Match[]
}

interface TournamentMatchesSectionProps {
  archive: TournamentArchive
  canManage: boolean
  currentPlayerId: string
  onRefresh: () => void
}

function getMatchSectionFilterKey(match: Match): string {
  return match.stage === 'group'
    ? `group:${match.groupId ?? 'unknown'}`
    : `stage:${match.stage}`
}

function getMatchSectionFilterOptions(archive: TournamentArchive) {
  const knownGroups = new Map(
    archive.groups.map((group) => [group.id, group.name]),
  )
  const groupIds = new Set([
    ...knownGroups.keys(),
    ...archive.matches.flatMap((match) =>
      match.stage === 'group' && match.groupId ? [match.groupId] : [],
    ),
  ])
  return [
    { value: 'all', label: 'All groups and stages' },
    ...[...groupIds]
      .sort((first, second) =>
        (knownGroups.get(first) ?? first).localeCompare(
          knownGroups.get(second) ?? second,
          undefined,
          { numeric: true },
        ),
      )
      .map((groupId) => ({
        value: `group:${groupId}`,
        label: knownGroups.get(groupId) ?? `Group ${groupId}`,
      })),
    ...stages
      .filter(
        (stage) =>
          stage !== 'group'
          && archive.matches.some((match) => match.stage === stage),
      )
      .map((stage) => ({
        value: `stage:${stage}`,
        label: stageLabels[stage],
      })),
  ]
}

function groupMatchesBySection(
  matches: readonly Match[],
  groups: readonly TournamentGroup[],
): MatchSection[] {
  const groupsById = new Map(groups.map((group) => [group.id, group]))
  const sections = new Map<string, MatchSection>()
  for (const match of matches) {
    const group =
      match.stage === 'group' && match.groupId
        ? groupsById.get(match.groupId)
        : undefined
    const roundNumber =
      match.stage === 'group' ? match.roundNumber ?? null : null
    const key =
      match.stage === 'group'
        ? `group:${match.groupId ?? 'unknown'}:round:${roundNumber ?? 'unknown'}`
        : `stage:${match.stage}`
    let section = sections.get(key)
    if (!section) {
      const groupName =
        match.stage === 'group'
          ? group?.name ?? (match.groupId ? `Group ${match.groupId}` : null)
          : null
      const title =
        match.stage === 'group'
          ? [
              groupName ?? 'Unassigned group',
              roundNumber ? `Round ${roundNumber}` : null,
            ]
              .filter(Boolean)
              .join(' · ')
          : stageLabels[match.stage]
      section = {
        key,
        title,
        stage: match.stage,
        groupName,
        roundNumber,
        matches: [],
      }
      sections.set(key, section)
    }
    section.matches.push(match)
  }

  return [...sections.values()].sort((first, second) => {
    if (first.stage === 'group' && second.stage === 'group') {
      return (
        (first.groupName ?? '').localeCompare(
          second.groupName ?? '',
          undefined,
          { numeric: true },
        )
        || (first.roundNumber ?? 0) - (second.roundNumber ?? 0)
      )
    }
    if (first.stage === 'group') return -1
    if (second.stage === 'group') return 1
    return stages.indexOf(first.stage) - stages.indexOf(second.stage)
  })
}

export function TournamentMatchesSection({
  archive,
  canManage,
  currentPlayerId,
  onRefresh,
}: TournamentMatchesSectionProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | MatchStatus>('all')
  const [sectionFilter, setSectionFilter] = useState('all')
  const participantsByPlayerId = useMemo(
  () =>
    new Map(
      archive.participants.map((participant) => [
        participant.playerId,
        participant,
      ]),
    ),
  [archive.participants],
)
  const sortedMatches = useMemo(
    () =>
      archive.matches.slice().sort((first, second) => {
        const statusRank: Record<MatchStatus, number> = {
          'in-progress': 0,
          scheduled: 1,
          postponed: 2,
          completed: 3,
        }
        const rankDifference =
          statusRank[first.status] - statusRank[second.status]
        if (rankDifference !== 0) return rankDifference

        const firstDate =
          first.scheduledAt?.getTime() ?? first.updatedAt?.getTime() ?? null
        const secondDate =
          second.scheduledAt?.getTime() ?? second.updatedAt?.getTime() ?? null
        if (first.status === 'completed') {
          return (secondDate ?? 0) - (firstDate ?? 0)
        }
        return (
          (firstDate ?? Number.MAX_SAFE_INTEGER)
          - (secondDate ?? Number.MAX_SAFE_INTEGER)
        )
      }),
    [archive.matches],
  )
  const sectionFilterOptions = useMemo(
    () => getMatchSectionFilterOptions(archive),
    [archive],
  )
  const visibleMatches = useMemo(
    () =>
      sortedMatches.filter((match) =>
        (statusFilter === 'all' || match.status === statusFilter)
        && (sectionFilter === 'all'
          || getMatchSectionFilterKey(match) === sectionFilter),
      ),
    [sectionFilter, sortedMatches, statusFilter],
  )
  const matchSections = useMemo(
    () => groupMatchesBySection(visibleMatches, archive.groups),
    [archive.groups, visibleMatches],
  )
  const allMatchesComplete =
    archive.matches.length > 0
    && archive.matches.every(
      (match) => match.status === 'completed' && match.score !== null,
    )
  const canManageMatches =
    canManage && archive.tournament.status !== 'completed'
  const isGroupFormat =
    archive.tournament.format === 'group-stage'
    || archive.tournament.format === 'round-robin'

  return (
    <section aria-labelledby="fixtures-heading" className="mt-8">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
            MATCHDAY
          </p>
          <h2 className="mt-1 text-base font-semibold text-white" id="fixtures-heading">
            Fixtures and results
          </h2>
        </div>
        <span className="text-xs text-muted">
          {archive.matches.length} {archive.matches.length === 1 ? 'fixture' : 'fixtures'}
        </span>
      </div>

      {canManageMatches && isGroupFormat ? (
        <TournamentFixtureGenerator
          archive={archive}
          onCreated={onRefresh}
        />
      ) : canManageMatches ? (
        archive.participants.length >= 2 ? (
          <FixtureEditor
            archive={archive}
            onCreated={onRefresh}
          />
        ) : (
          <SurfaceCard className="p-4 text-xs leading-5 text-muted">
            Add at least two players to the tournament roster before scheduling
            a fixture.
          </SurfaceCard>
        )
      ) : null}

      {archive.matches.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-3">
          <label className="block min-w-48">
            <span className="mb-1.5 block text-[10px] font-semibold text-muted">
              Group or stage
            </span>
            <select
              aria-label="Filter matches by group or stage"
              className="auth-input min-h-10 w-full rounded-lg border border-line bg-ink-950/70 px-3 text-xs text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15"
              onChange={(event) => setSectionFilter(event.currentTarget.value)}
              value={sectionFilter}
            >
              {sectionFilterOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block min-w-44">
            <span className="mb-1.5 block text-[10px] font-semibold text-muted">
              Status
            </span>
            <select
              aria-label="Filter matches by status"
              className="auth-input min-h-10 w-full rounded-lg border border-line bg-ink-950/70 px-3 text-xs text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15"
              onChange={(event) =>
                setStatusFilter(
                  event.currentTarget.value === 'all'
                    ? 'all'
                    : matchStatuses.find(
                        (status) => status === event.currentTarget.value,
                      ) ?? 'all',
                )
              }
              value={statusFilter}
            >
              <option value="all">All statuses</option>
              {matchStatuses.map((status) => (
                <option key={status} value={status}>
                  {formatMatchStatus(status)}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {archive.matches.length > 0 && matchSections.length > 0 ? (
        <div className="mt-5 space-y-6">
          {matchSections.map((section) => (
            <section aria-label={section.title} key={section.key}>
              <h3 className="mb-3 text-xs font-semibold tracking-wide text-muted">
                {section.title}
              </h3>
              <div className="space-y-3">
                {section.matches.map((match) => (
                  <FixtureCard
                  canManage={canManageMatches}
                  currentPlayerId={currentPlayerId}
                  groupName={section.groupName}
                  key={`${match.id}-${match.updatedAt?.getTime() ?? 0}`}
                  match={match}
                  onChanged={onRefresh}
                  participantsByPlayerId={participantsByPlayerId}
                  playersById={archive.playersById}
                  teamBadgePathsById={archive.teamBadgePathsById}
                  teamNamesById={archive.teamNamesById}
                />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : archive.matches.length > 0 ? (
        <SurfaceCard className="mt-4 p-4 text-xs leading-5 text-muted">
          No fixtures match these filters.
        </SurfaceCard>
      ) : (
        <SurfaceCard className="mt-4">
          <EmptyState
            description={
              canManage
                ? isGroupFormat
                  ? archive.tournament.fixtureGenerationComplete === true
                    ? 'The tournament is marked as generated, but no fixture records are available. Contact an administrator.'
                    : archive.tournament.groupSetupComplete === true
                      ? 'Generate and review the group schedule above. Fixtures will appear here after you confirm it.'
                      : 'Confirm tournament groups above before generating the schedule.'
                  : 'Create a fixture from players on this tournament’s roster. Results can be recorded after each match.'
                : 'Fixtures will appear here when an administrator schedules them.'
            }
            icon={CalendarPlus}
            title="No fixtures yet"
          />
        </SurfaceCard>
      )}

      {canManageMatches
        && allMatchesComplete
        && archive.tournament.format !== 'group-stage' && (
        <CompleteTournamentPanel
          archive={archive}
          onCompleted={onRefresh}
        />
      )}
    </section>
  )
}

function FixtureEditor({
  archive,
  onCreated,
}: {
  archive: TournamentArchive
  onCreated: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const dateValue = String(formData.get('scheduledAt') ?? '')
    const scheduledAt = dateValue ? new Date(dateValue) : null
    setBusy(true)
    setError('')
    setSuccess('')

    try {
      const stageValue = String(formData.get('stage') ?? '')
      const stage = stages.find((item) => item === stageValue)
      if (!stage) throw new Error('Choose a supported match stage.')
      await scheduleTournamentMatch({
        tournamentId: archive.tournament.id,
        homePlayerId: String(formData.get('homePlayerId') ?? ''),
        awayPlayerId: String(formData.get('awayPlayerId') ?? ''),
        stage,
        scheduledAt,
      })
      form.reset()
      setSuccess('Fixture scheduled.')
      onCreated()
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  const roster = archive.participants
    .map((participant) => archive.playersById.get(participant.playerId))
    .filter((player): player is PlayerProfile => player !== undefined)
    .sort((first, second) => first.displayName.localeCompare(second.displayName))
  const availableStages = stages.filter((stage) => stage !== 'group')

  return (
    <SurfaceCard className="p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <CalendarPlus aria-hidden="true" size={17} />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-white">Schedule a fixture</h3>
          <p className="mt-1 text-xs leading-5 text-muted">
            Choose two players from this roster. The date and time are optional.
          </p>
        </div>
      </div>

      <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={(event) => void handleSubmit(event)}>
        <label className="block">
          <span className="mb-2 block text-xs font-medium text-white">
            Home player
          </span>
          <select
            className="auth-input min-h-11 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy}
            name="homePlayerId"
            required
            defaultValue=""
          >
            <option disabled value="">Select a player</option>
            {roster.map((player) => (
              <option key={player.id} value={player.id}>
                {player.displayName}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-2 block text-xs font-medium text-white">
            Away player
          </span>
          <select
            className="auth-input min-h-11 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy}
            name="awayPlayerId"
            required
            defaultValue=""
          >
            <option disabled value="">Select a player</option>
            {roster.map((player) => (
              <option key={player.id} value={player.id}>
                {player.displayName}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-2 block text-xs font-medium text-white">
            Match stage
          </span>
          <select
            className="auth-input min-h-11 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy}
            name="stage"
            required
            defaultValue=""
          >
            <option disabled value="">Select a stage</option>
            {availableStages.map((stage) => (
              <option key={stage} value={stage}>
                {stageLabels[stage]}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-2 block text-xs font-medium text-white">
            Date and time <span className="font-normal text-muted">(optional)</span>
          </span>
          <input
            className="auth-input min-h-11 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy}
            name="scheduledAt"
            type="datetime-local"
          />
        </label>

        <div className="space-y-3 sm:col-span-2">
          <FormFeedback kind="error" message={error} />
          <FormFeedback kind="success" message={success} />
          <button
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
            disabled={busy || roster.length < 2}
            type="submit"
          >
            <CalendarPlus aria-hidden="true" size={15} />
            {busy ? 'Scheduling…' : 'Schedule fixture'}
          </button>
        </div>
      </form>
    </SurfaceCard>
  )
}

function TournamentFixtureGenerator({
  archive,
  onCreated,
}: {
  archive: TournamentArchive
  onCreated: () => void
}) {
  const [draftSchedule, setDraftSchedule] =
    useState<RoundRobinSchedule | null>(null)
  const [scheduleDatesEnabled, setScheduleDatesEnabled] = useState(false)
  const [scheduledAtByFixture, setScheduledAtByFixture] =
    useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const generationComplete =
    archive.tournament.fixtureGenerationComplete === true
  if (generationComplete) {
    const expectedFixtureCount = archive.tournament.fixtureCount
    const savedGroupFixtureCount = archive.matches.filter(
      (match) =>
        match.stage === 'group'
        && match.groupId !== null
        && match.roundNumber !== undefined,
    ).length
    const savedByes = getSavedRoundByes(archive)
    const hasCountMismatch =
      expectedFixtureCount !== undefined
      && expectedFixtureCount !== savedGroupFixtureCount
    return (
      <SurfaceCard className="p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
            <Check aria-hidden="true" size={17} />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-white">
              Group fixtures generated
            </h3>
            <p className="mt-1 text-xs leading-5 text-muted">
              {expectedFixtureCount ?? savedGroupFixtureCount} group fixtures are saved.
              The schedule can only be generated once.
            </p>
          </div>
        </div>
        {hasCountMismatch && (
          <p
            className="mt-4 rounded-lg border border-amber-300/20 bg-amber-300/[0.05] p-3 text-[11px] leading-5 text-amber-100"
            role="alert"
          >
            The saved fixture count does not match the generated schedule
            metadata. Review the tournament records before continuing.
          </p>
        )}
        {savedByes.length > 0 && (
          <div className="mt-4 rounded-lg border border-line bg-white/[0.02] p-3">
            <p className="text-[10px] font-bold tracking-[0.12em] text-muted">
              ROUND BYES
            </p>
            <ul className="mt-2 space-y-1">
              {savedByes.map((bye) => (
                <li
                  className="text-[11px] leading-5 text-muted"
                  key={`${bye.groupId}-${bye.roundNumber}`}
                >
                  {bye.groupName} · Round {bye.roundNumber}: {bye.playerName}
                </li>
              ))}
            </ul>
          </div>
        )}
      </SurfaceCard>
    )
  }

  if (archive.matches.length > 0) {
    return (
      <SurfaceCard className="p-4">
        <p className="text-xs leading-5 text-amber-100" role="alert">
          Fixtures already exist for this tournament, so automatic generation
          is disabled to prevent duplicates. Review the saved fixtures below.
        </p>
      </SurfaceCard>
    )
  }

  if (archive.tournament.groupSetupComplete !== true) {
    return (
      <SurfaceCard className="p-4">
        <p className="text-xs leading-5 text-muted">
          Confirm the tournament groups above before generating fixtures.
        </p>
      </SurfaceCard>
    )
  }

  if (archive.groups.length === 0) {
    return (
      <SurfaceCard className="p-4">
        <p className="text-xs leading-5 text-red-100" role="alert">
          Group setup is marked as confirmed, but no groups were found. Contact
          an administrator before generating fixtures.
        </p>
      </SurfaceCard>
    )
  }

  function createSchedule() {
    const participantGroupIds = new Map(
      archive.participants.map((participant) => [
        participant.playerId,
        participant.groupId,
      ]),
    )
    const groupedPlayerIds = archive.groups.flatMap((group) => group.playerIds)
    if (
      groupedPlayerIds.length !== archive.participants.length
      || groupedPlayerIds.some(
        (playerId) => participantGroupIds.get(playerId) === undefined,
      )
      || archive.groups.some((group) =>
        group.playerIds.some(
          (playerId) => participantGroupIds.get(playerId) !== group.id,
        ),
      )
    ) {
      throw new Error(
        'Saved groups do not match the tournament roster. Review group setup before generating fixtures.',
      )
    }

    return generateRoundRobinFixtures(archive.groups)
  }

  async function handleConfirmFixtures() {
    if (!draftSchedule) return
    setBusy(true)
    setError('')
    try {
      const scheduledDates: Record<string, Date | null> = {}
      if (scheduleDatesEnabled) {
        for (const fixture of draftSchedule.fixtures) {
          const fixtureKey = getRoundRobinFixtureKey(fixture)
          const dateValue = scheduledAtByFixture[fixtureKey]
          if (!dateValue) continue
          const scheduledAt = new Date(dateValue)
          if (Number.isNaN(scheduledAt.getTime())) {
            throw new Error('Enter a valid date and time for each scheduled fixture.')
          }
          scheduledDates[fixtureKey] = scheduledAt
        }
      }

      await generateTournamentFixtures({
        tournamentId: archive.tournament.id,
        scheduledAtByFixture: scheduledDates,
      })
      onCreated()
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  function handleGenerateFixtures() {
    setError('')
    try {
      setDraftSchedule(createSchedule())
      setScheduledAtByFixture({})
      setScheduleDatesEnabled(false)
    } catch (generationError) {
      setError(getAuthErrorMessage(generationError))
    }
  }

  function handleCancelReview() {
    setDraftSchedule(null)
    setScheduledAtByFixture({})
    setScheduleDatesEnabled(false)
    setError('')
  }

  return (
    <SurfaceCard className="p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <Shuffle aria-hidden="true" size={17} />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-white">
            Generate group fixtures
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted">
            Every player will meet each other player in their group once. Odd
            groups receive one bye per round.
          </p>
        </div>
      </div>

      <div className="mt-5 space-y-3">
        <FormFeedback kind="error" message={error} />
        {!draftSchedule ? (
          <button
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent"
            onClick={handleGenerateFixtures}
            type="button"
          >
            <Shuffle aria-hidden="true" size={15} />
            Generate fixtures
          </button>
        ) : (
          <>
            <div className="rounded-xl border border-accent/20 bg-accent/[0.05] p-4 text-xs leading-5 text-muted">
              Review {draftSchedule.fixtures.length}{' '}
              {draftSchedule.fixtures.length === 1 ? 'fixture' : 'fixtures'} and{' '}
              {draftSchedule.byeCount}{' '}
              {draftSchedule.byeCount === 1 ? 'bye' : 'byes'} before saving.
              Nothing has been written to Firestore yet.
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-line bg-white/[0.02] p-3">
              <input
                checked={scheduleDatesEnabled}
                className="mt-0.5 size-4 accent-[#d1ff65]"
                disabled={busy}
                onChange={(event) =>
                  setScheduleDatesEnabled(event.currentTarget.checked)
                }
                type="checkbox"
              />
              <span>
                <span className="block text-xs font-medium text-white">
                  Add optional dates and times
                </span>
                <span className="mt-1 block text-[10px] leading-4 text-muted">
                  Leave any fixture blank to save it without a scheduled time.
                </span>
              </span>
            </label>

            <div className="space-y-4">
              {draftSchedule.groups.map((group) => (
                <section
                  aria-label={`${group.groupName} generated fixtures`}
                  className="overflow-hidden rounded-xl border border-line"
                  key={group.groupId}
                >
                  <div className="flex items-center justify-between gap-3 border-b border-line bg-white/[0.02] px-4 py-3">
                    <h4 className="text-sm font-semibold text-white">
                      {group.groupName}
                    </h4>
                    <span className="text-[11px] text-muted">
                      {group.rounds.reduce(
                        (count, round) => count + round.fixtures.length,
                        0,
                      )}{' '}
                      fixtures
                    </span>
                  </div>
                  <div className="divide-y divide-line">
                    {group.rounds.map((round) => (
                      <div className="px-4 py-3" key={round.roundNumber}>
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-white">
                            Round {round.roundNumber}
                          </p>
                          {round.byePlayerId && (
                            <p className="text-[10px] text-muted">
                              Bye: {archive.playersById.get(round.byePlayerId)?.displayName
                                ?? 'Player details unavailable'}
                            </p>
                          )}
                        </div>
                        <div className="space-y-2">
                          {round.fixtures.map((fixture) => (
                            <div
                              className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-ink-950/30 p-3"
                              key={getRoundRobinFixtureKey(fixture)}
                            >
                              <p className="min-w-0 text-xs font-medium text-white">
                                {archive.playersById.get(fixture.homePlayerId)?.displayName
                                  ?? 'Player details unavailable'}
                                <span className="px-2 text-muted">vs</span>
                                {archive.playersById.get(fixture.awayPlayerId)?.displayName
                                  ?? 'Player details unavailable'}
                              </p>
                              {scheduleDatesEnabled && (
                                <label className="block min-w-48">
                                  <span className="sr-only">
                                    Date and time for round {round.roundNumber} in {group.groupName}
                                  </span>
                                  <input
                                    className="auth-input min-h-9 w-full rounded-lg border border-line bg-ink-950/70 px-2.5 text-[11px] text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:opacity-50"
                                    disabled={busy}
                                    onChange={(event) =>
                                      setScheduledAtByFixture((current) => ({
                                        ...current,
                                        [getRoundRobinFixtureKey(fixture)]:
                                          event.currentTarget.value,
                                      }))
                                    }
                                    type="datetime-local"
                                    value={
                                      scheduledAtByFixture[
                                        getRoundRobinFixtureKey(fixture)
                                      ] ?? ''
                                    }
                                  />
                                </label>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
                disabled={busy}
                onClick={() => void handleConfirmFixtures()}
                type="button"
              >
                <Check aria-hidden="true" size={15} />
                {busy ? 'Saving fixtures…' : 'Confirm and save fixtures'}
              </button>
              <button
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-line px-4 text-xs font-semibold text-white outline-none transition hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50"
                disabled={busy}
                onClick={handleCancelReview}
                type="button"
              >
                <RotateCcw aria-hidden="true" size={14} />
                Cancel review
              </button>
            </div>
          </>
        )}
      </div>
    </SurfaceCard>
  )
}

function getSavedRoundByes(
  archive: TournamentArchive,
): Array<{
  groupId: string
  groupName: string
  roundNumber: number
  playerName: string
}> {
  const savedMatchesByRound = new Map<string, Match[]>()
  for (const match of archive.matches) {
    if (!match.groupId || match.roundNumber === undefined) continue
    const key = `${match.groupId}:${match.roundNumber}`
    const matches = savedMatchesByRound.get(key) ?? []
    matches.push(match)
    savedMatchesByRound.set(key, matches)
  }

  const byes: Array<{
    groupId: string
    groupName: string
    roundNumber: number
    playerName: string
  }> = []
  for (const group of archive.groups) {
    if (group.playerIds.length % 2 !== 1) continue
    const fixturesPerRound = (group.playerIds.length - 1) / 2
    for (let roundNumber = 1; roundNumber <= group.playerIds.length; roundNumber += 1) {
      const roundMatches =
        savedMatchesByRound.get(`${group.id}:${roundNumber}`) ?? []
      if (roundMatches.length !== fixturesPerRound) continue
      const playersInRound = new Set(
        roundMatches.flatMap((match) => [
          match.homePlayerId,
          match.awayPlayerId,
        ]),
      )
      const byePlayerIds = group.playerIds.filter(
        (playerId) => !playersInRound.has(playerId),
      )
      const byePlayerId = byePlayerIds.length === 1 ? byePlayerIds[0] : undefined
      if (!byePlayerId) continue
      byes.push({
        groupId: group.id,
        groupName: group.name,
        roundNumber,
        playerName:
          archive.playersById.get(byePlayerId)?.displayName
          ?? 'Player details unavailable',
      })
    }
  }
  return byes
}

function FixtureCard({
  canManage,
  currentPlayerId,
  groupName,
  match,
  onChanged,
  participantsByPlayerId,
  playersById,
  teamBadgePathsById,
  teamNamesById,
}: {
  canManage: boolean
  currentPlayerId: string
  groupName: string | null
  match: Match
  onChanged: () => void
  participantsByPlayerId: ReadonlyMap<string, TournamentParticipant>
  playersById: ReadonlyMap<string, PlayerProfile>
  teamBadgePathsById: ReadonlyMap<string, string>
  teamNamesById: ReadonlyMap<string, string>
}) {
  return (
    <details className="group">
      <summary className="block cursor-pointer list-none rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
        <MatchRow
          highlightPlayerId={currentPlayerId}
          match={match}
          participantsByPlayerId={participantsByPlayerId}
          playersById={playersById}
          teamBadgePathsById={teamBadgePathsById}
          teamNamesById={teamNamesById}
          variant="scoreboard"
        />
        <span className="flex items-center justify-end gap-1.5 px-2 pt-2 text-[10px] font-semibold text-muted">
          {canManage ? 'View details and manage fixture' : 'View match details'}
          <ChevronDown
            aria-hidden="true"
            className="transition-transform group-open:rotate-180"
            size={13}
          />
        </span>
      </summary>
      <div className="mt-2 rounded-2xl border border-line bg-panel p-4 sm:p-5">
        <h3 className="text-xs font-semibold text-white">Match details</h3>
        <dl className="mt-3 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt className="text-[10px] text-muted">Stage</dt>
            <dd className="mt-1 font-medium text-white">
              {formatMatchStage(match.stage)}
            </dd>
          </div>
          {match.stage === 'group' && (
            <div>
              <dt className="text-[10px] text-muted">Group and round</dt>
              <dd className="mt-1 font-medium text-white">
                {[groupName, match.roundNumber ? `Round ${match.roundNumber}` : null]
                  .filter(Boolean)
                  .join(' · ') || 'Group details unavailable'}
              </dd>
            </div>
          )}
          <div>
            <dt className="text-[10px] text-muted">Status</dt>
            <dd className="mt-1 font-medium text-white">
              {formatMatchStatus(match.status)}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] text-muted">Date and time</dt>
            <dd className="mt-1 font-medium text-white">
              {match.scheduledAt
                ? formatShortDateTime(match.scheduledAt)
                : 'Not scheduled'}
            </dd>
          </div>
          {match.score && (
            <div>
              <dt className="text-[10px] text-muted">Current score</dt>
              <dd className="mt-1 font-semibold tabular-nums text-white">
                {match.score.home} – {match.score.away}
              </dd>
            </div>
          )}
          {match.penaltyScore && (
            <div>
              <dt className="text-[10px] text-muted">Penalty shootout</dt>
              <dd className="mt-1 font-semibold tabular-nums text-white">
                {match.penaltyScore.home} – {match.penaltyScore.away}
              </dd>
            </div>
          )}
        </dl>
        {canManage && (
          <MatchControls
            key={match.id}
            match={match}
            onChanged={onChanged}
            playersById={playersById}
          />
        )}
      </div>
    </details>
  )
}

function MatchControls({
  match,
  onChanged,
  playersById,
}: {
  match: Match
  onChanged: () => void
  playersById: ReadonlyMap<string, PlayerProfile>
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const homeField = `home-goals-${match.id}`
  const awayField = `away-goals-${match.id}`
  const homePenaltyField = `home-penalties-${match.id}`
  const awayPenaltyField = `away-penalties-${match.id}`
  const scheduledAtField = `scheduled-at-${match.id}`
  const homePlayerName =
    playersById.get(match.homePlayerId)?.displayName ?? 'Home player'
  const awayPlayerName =
    playersById.get(match.awayPlayerId)?.displayName ?? 'Away player'

  async function saveScore(form: HTMLFormElement, completeMatch: boolean) {
    const formData = new FormData(form)
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const score = {
        home: Number(formData.get(homeField)),
        away: Number(formData.get(awayField)),
      }
      const homePenaltyValue = String(formData.get(homePenaltyField) ?? '')
      const awayPenaltyValue = String(formData.get(awayPenaltyField) ?? '')
      if ((homePenaltyValue === '') !== (awayPenaltyValue === '')) {
        throw new Error('Enter both penalty scores or leave both blank.')
      }
      const penaltyScore =
        homePenaltyValue === ''
          ? null
          : {
              home: Number(homePenaltyValue),
              away: Number(awayPenaltyValue),
            }
      if (completeMatch) {
        await saveTournamentMatchResult(match.id, score, penaltyScore)
        setSuccess('Match result saved and match completed.')
      } else {
        await updateTournamentMatchScore(match.id, score)
        setSuccess('Live score updated. Match remains in progress.')
      }
      onChanged()
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  function handleSaveResult(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    void saveScore(form, match.status !== 'in-progress')
  }

  function handleCompleteInProgressMatch(
    event: MouseEvent<HTMLButtonElement>,
  ) {
    const form = event.currentTarget.form
    if (form) void saveScore(form, true)
  }

  async function handleReschedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    const dateValue = String(formData.get(scheduledAtField) ?? '')
    const scheduledAt = dateValue ? new Date(dateValue) : null
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await rescheduleTournamentMatch(match.id, scheduledAt)
      setSuccess(
        scheduledAt ? 'Fixture date and time updated.' : 'Scheduled time removed.',
      )
      onChanged()
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function handleStatusChange(status: MatchStatus) {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await updateTournamentMatchStatus(match.id, status)
      setSuccess('Fixture status updated.')
      onChanged()
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  const nextStatusActions: Partial<Record<MatchStatus, {
    status: MatchStatus
    label: string
    icon: typeof Play
  }[]>> = {
    scheduled: [
      { status: 'in-progress', label: 'Start match', icon: Play },
      { status: 'postponed', label: 'Postpone', icon: TimerOff },
    ],
    'in-progress': [
      { status: 'scheduled', label: 'Return to scheduled', icon: RotateCcw },
      { status: 'postponed', label: 'Postpone', icon: TimerOff },
    ],
    postponed: [
      { status: 'scheduled', label: 'Mark as scheduled', icon: RotateCcw },
    ],
  }

  return (
    <SurfaceCard className="p-4 sm:p-5">
      {match.status !== 'completed' && (
        <div className="mb-4 flex flex-wrap gap-2">
          {(nextStatusActions[match.status] ?? []).map(({ status, label, icon: Icon }) => (
            <button
              className="inline-flex min-h-9 items-center gap-2 rounded-lg border border-line px-3 text-[11px] font-semibold text-muted outline-none transition hover:bg-white/[0.04] hover:text-white focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
              disabled={busy}
              key={status}
              onClick={() => void handleStatusChange(status)}
              type="button"
            >
              <Icon aria-hidden="true" size={14} />
              {label}
            </button>
          ))}
        </div>
      )}

      <form
        className="grid items-end gap-3 sm:grid-cols-[1fr_auto_1fr_auto]"
        onSubmit={(event) => void handleSaveResult(event)}
      >
        <AuthTextField
          defaultValue={match.score?.home ?? ''}
          disabled={busy}
          id={homeField}
          label={`${homePlayerName} goals`}
          max={99}
          min={0}
          required
          type="number"
        />
        <span className="pb-3 text-center text-xs font-semibold text-muted">
          –
        </span>
        <AuthTextField
          defaultValue={match.score?.away ?? ''}
          disabled={busy}
          id={awayField}
          label={`${awayPlayerName} goals`}
          max={99}
          min={0}
          required
          type="number"
        />
        {match.stage !== 'group' && (
          <div className="grid gap-3 border-t border-line pt-3 sm:col-span-4 sm:grid-cols-[1fr_auto_1fr]">
            <AuthTextField
              defaultValue={match.penaltyScore?.home ?? ''}
              disabled={busy}
              id={homePenaltyField}
              label={`${homePlayerName} penalties`}
              max={99}
              min={0}
              type="number"
            />
            <span className="hidden pb-3 text-center text-xs font-semibold text-muted sm:block">
              –
            </span>
            <AuthTextField
              defaultValue={match.penaltyScore?.away ?? ''}
              disabled={busy}
              id={awayPenaltyField}
              label={`${awayPlayerName} penalties`}
              max={99}
              min={0}
              type="number"
            />
            <p className="text-[10px] leading-4 text-muted sm:col-span-3">
              Required only when regulation time ends level. The higher
              shootout score advances.
            </p>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
            disabled={busy}
            type="submit"
          >
            <Goal aria-hidden="true" size={15} />
            {busy
              ? 'Saving…'
              : match.status === 'in-progress'
                ? 'Save live score'
                : match.status === 'completed'
                  ? 'Update result'
                  : 'Save result'}
          </button>
          {match.status === 'in-progress' && (
            <button
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-xs font-semibold text-white outline-none transition hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
              disabled={busy}
              onClick={handleCompleteInProgressMatch}
              type="button"
            >
              <Check aria-hidden="true" size={15} />
              Complete match
            </button>
          )}
        </div>
      </form>

      {(match.status === 'scheduled' || match.status === 'postponed') && (
        <form
          className="mt-4 grid items-end gap-3 border-t border-line pt-4 sm:grid-cols-[minmax(0,1fr)_auto]"
          onSubmit={(event) => void handleReschedule(event)}
        >
          <div>
            <AuthTextField
              defaultValue={toLocalDateTimeValue(match.scheduledAt)}
              disabled={busy}
              id={scheduledAtField}
              label="Reschedule date and time"
              type="datetime-local"
            />
            <p className="mt-1 text-[10px] text-muted">
              Leave blank to remove the scheduled time.
            </p>
          </div>
          <button
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-line px-4 text-xs font-semibold text-white outline-none transition hover:bg-white/[0.04] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
            disabled={busy}
            type="submit"
          >
            <CalendarPlus aria-hidden="true" size={14} />
            {busy ? 'Saving…' : 'Save schedule'}
          </button>
        </form>
      )}

      <div className="mt-3 space-y-3">
        <FormFeedback kind="error" message={error} />
        <FormFeedback kind="success" message={success} />
      </div>
    </SurfaceCard>
  )
}

function toLocalDateTimeValue(date: Date | null): string {
  if (!date) return ''
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 16)
}

function CompleteTournamentPanel({
  archive,
  onCompleted,
}: {
  archive: TournamentArchive
  onCompleted: () => void
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const finalMatches = archive.matches.filter(
    (match) => match.stage === 'final',
  )
  const hasMultipleFinals = finalMatches.length > 1
  const finalMatch = finalMatches.length === 1 ? finalMatches[0] : null
  const finalHomeAdvances = finalMatch?.score
    ? finalMatch.score.home === finalMatch.score.away
      ? finalMatch.penaltyScore
        && finalMatch.penaltyScore.home !== finalMatch.penaltyScore.away
        ? finalMatch.penaltyScore.home > finalMatch.penaltyScore.away
        : null
      : finalMatch.score.home > finalMatch.score.away
    : null
  const automaticResult =
    finalMatch && finalHomeAdvances !== null
      ? {
          winnerId: finalHomeAdvances
            ? finalMatch.homePlayerId
            : finalMatch.awayPlayerId,
          runnerUpId: finalHomeAdvances
            ? finalMatch.awayPlayerId
            : finalMatch.homePlayerId,
        }
      : null
  const roster = archive.participants
    .map((participant) => archive.playersById.get(participant.playerId))
    .filter((player): player is PlayerProfile => player !== undefined)
    .sort((first, second) => first.displayName.localeCompare(second.displayName))

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!window.confirm('Complete this tournament? Completed records will be locked.')) {
      return
    }

    const formData = new FormData(event.currentTarget)
    const winnerId =
      automaticResult?.winnerId ?? String(formData.get('winnerId') ?? '')
    const runnerUpId =
      automaticResult?.runnerUpId ?? String(formData.get('runnerUpId') ?? '')
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      if (winnerId === runnerUpId) {
        throw new Error('Champion and runner-up must be different players.')
      }
      await completeTournament(
        archive.tournament.id,
        winnerId,
        runnerUpId,
      )
      setSuccess('Tournament completed and champion recorded.')
      onCompleted()
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SurfaceCard className="mt-4 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <Goal aria-hidden="true" size={17} />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-white">Finish this tournament</h3>
          {hasMultipleFinals ? (
            <p className="mt-1 text-xs leading-5 text-red-200">
              More than one final fixture is recorded. Review the fixtures
              before finishing this tournament.
            </p>
          ) : automaticResult ? (
            <p className="mt-1 text-xs leading-5 text-muted">
              The saved final result records{' '}
              <span className="font-semibold text-white">
                {archive.playersById.get(automaticResult.winnerId)?.displayName
                  ?? 'the final winner'}
              </span>{' '}
              as champion.
            </p>
          ) : (
            <p className="mt-1 text-xs leading-5 text-muted">
              All fixtures are complete. Select the final placements to finish
              the season.
            </p>
          )}
        </div>
      </div>

      {!hasMultipleFinals && (
        <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={(event) => void handleSubmit(event)}>
          {automaticResult ? (
            <div className="rounded-xl border border-line bg-ink-950/30 p-3 text-xs leading-5 text-muted sm:col-span-2">
              Champion: {archive.playersById.get(automaticResult.winnerId)?.displayName
                ?? 'Player details unavailable'}
              {' · '}
              Runner-up: {archive.playersById.get(automaticResult.runnerUpId)?.displayName
                ?? 'Player details unavailable'}
            </div>
          ) : (
            <>
              <label className="block">
                <span className="mb-2 block text-xs font-medium text-white">
                  Champion
                </span>
                <select
                  className="auth-input min-h-11 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={busy}
                  name="winnerId"
                  required
                  defaultValue=""
                >
                  <option disabled value="">Select champion</option>
                  {roster.map((player) => (
                    <option key={player.id} value={player.id}>
                      {player.displayName}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="mb-2 block text-xs font-medium text-white">
                  Runner-up
                </span>
                <select
                  className="auth-input min-h-11 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={busy}
                  name="runnerUpId"
                  required
                  defaultValue=""
                >
                  <option disabled value="">Select runner-up</option>
                  {roster.map((player) => (
                    <option key={player.id} value={player.id}>
                      {player.displayName}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          <div className="space-y-3 sm:col-span-2">
            <FormFeedback kind="error" message={error} />
            <FormFeedback kind="success" message={success} />
            <button
              className="min-h-10 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
              disabled={busy || (!automaticResult && roster.length < 2)}
              type="submit"
            >
              {busy ? 'Finishing…' : 'Complete tournament'}
            </button>
          </div>
        </form>
      )}
    </SurfaceCard>
  )
}
