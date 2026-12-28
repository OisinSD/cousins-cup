import { ArrowLeft, CircleCheck, CirclePlus, Trophy, UsersRound } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { FormFeedback } from '../components/auth/FormFeedback'
import { AsyncState } from '../components/data/AsyncState'
import { MatchRow } from '../components/data/MatchRow'
import { FinalMatchCard } from '../components/data/FinalMatchCard'
import { Badge } from '../components/ui/Badge'
import { EmptyState } from '../components/ui/EmptyState'
import { SurfaceCard } from '../components/ui/SurfaceCard'
import { TournamentGroupSetup } from '../components/tournaments/TournamentGroupSetup'
import { TournamentKnockoutSection } from '../components/tournaments/TournamentKnockoutSection'
import { TournamentMatchesSection } from '../components/tournaments/TournamentMatchesSection'
import { TournamentStandingsSection } from '../components/tournaments/TournamentStandingsSection'
import tournamentBackdrop from '../assets/fifaActionImage.jpeg'
import {
  getPlayerDirectoryData,
  getTournamentArchive,
} from '../services/competitionReadService'
import {
  addTournamentParticipants,
  updateTournamentParticipantTeamName,
  updateTournamentStatus,
} from '../services/tournamentManagementService'
import type {
  PlayerProfile,
  TournamentArchive,
  TournamentStatus,
} from '../types/domain'
import {
  formatMatchStage,
  formatTournamentFormat,
  formatTournamentStatus,
} from '../utils/competitionFormat'
import { getAuthErrorMessage } from '../utils/authErrors'

type TournamentTab = 'overview' | 'groups' | 'fixtures' | 'knockout' | 'management'

const editableStatuses: readonly TournamentStatus[] = [
  'upcoming',
  'registration',
  'team-selection',
  'in-progress',
]

export function TournamentManagementPage() {
  const { user, role } = useAuth()
  const { tournamentId } = useParams()
  if (!user) return <Navigate replace to="/login" />
  if (!tournamentId) return <Navigate replace to="/tournaments" />

  return (
    <LoadedTournamentManagementPage
      currentPlayerId={user.uid}
      key={tournamentId}
      role={role}
      tournamentId={tournamentId}
    />
  )
}

function LoadedTournamentManagementPage({
  currentPlayerId,
  role,
  tournamentId,
}: {
  currentPlayerId: string
  role: 'admin' | 'player'
  tournamentId: string
}) {
  const [archive, setArchive] = useState<TournamentArchive | null>(null)
  const [players, setPlayers] = useState<PlayerProfile[]>([])
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)
  const [statusDraft, setStatusDraft] = useState<TournamentStatus>('upcoming')
  const [statusBusy, setStatusBusy] = useState(false)
  const [statusError, setStatusError] = useState('')
  const [statusSuccess, setStatusSuccess] = useState('')
  const [selectedTab, setSelectedTab] = useState<{
    tournamentId: string
    tab: TournamentTab
  } | null>(null)
  const activeTab =
    selectedTab?.tournamentId === tournamentId ? selectedTab.tab : null

  useEffect(() => {
    let active = true
    const request = async () => {
      const tournamentArchive = await getTournamentArchive(tournamentId)
      const playerDirectory =
        role === 'admin'
        && tournamentArchive
        && tournamentArchive.tournament.status !== 'completed'
          ? await getPlayerDirectoryData()
          : []
      return { tournamentArchive, playerDirectory }
    }

    void request()
      .then(({ tournamentArchive, playerDirectory }) => {
        if (!active) return
        setArchive(tournamentArchive)
        setNotFound(tournamentArchive === null)
        setPlayers(playerDirectory)
        if (tournamentArchive) {
          setSelectedTab((currentSelection) =>
            currentSelection?.tournamentId === tournamentId
              ? currentSelection
              : {
                  tournamentId,
                  tab: getDefaultTournamentTab(tournamentArchive),
                },
          )
          setStatusDraft(tournamentArchive.tournament.status)
        }
      })
      .catch((requestError: unknown) => {
        if (active) setError(getAuthErrorMessage(requestError))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [role, tournamentId, reload])

  function refresh() {
    setLoading(true)
    setError('')
    setReload((value) => value + 1)
  }

  async function handleStatusSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setStatusBusy(true)
    setStatusError('')
    setStatusSuccess('')
    try {
      await updateTournamentStatus(tournamentId, statusDraft)
      setStatusSuccess('Tournament status updated.')
      refresh()
    } catch (requestError) {
      setStatusError(getAuthErrorMessage(requestError))
    } finally {
      setStatusBusy(false)
    }
  }

  const rosterHasGroups =
    archive !== null
    && (archive.tournament.groupSetupComplete === true
      || archive.groups.length > 0
      || archive.participants.some((participant) => participant.groupId !== null))
  const canEditRoster =
    role === 'admin'
    && archive !== null
    && (archive.tournament.status === 'upcoming'
      || archive.tournament.status === 'registration')
    && !rosterHasGroups
  const currentParticipant = archive?.participants.find(
    (participant) => participant.playerId === currentPlayerId,
    ) ?? null
  const tabs: { id: TournamentTab; label: string }[] = archive
    ? [
        { id: 'overview', label: 'Overview' },
        ...(archive.tournament.format === 'group-stage'
          || archive.tournament.format === 'round-robin'
          ? [{ id: 'groups' as const, label: 'Groups' }]
          : []),
        ...(archive.tournament.format !== 'knockout'
          ? [{ id: 'fixtures' as const, label: 'Fixtures & Results' }]
          : []),
        ...(archive.tournament.format === 'group-stage'
          || archive.tournament.format === 'knockout'
          ? [{ id: 'knockout' as const, label: 'Knockout Stage' }]
          : []),
        ...(role === 'admin'
          ? [{ id: 'management' as const, label: 'Management' }]
          : []),
      ]
    : []

  return (
    <>
      <Link
        className="mb-6 inline-flex items-center gap-2 text-xs font-semibold text-muted transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        to="/tournaments"
      >
        <ArrowLeft aria-hidden="true" size={15} />
        All tournaments
      </Link>
      <AsyncState
        error={error}
        loading={loading}
        loadingLabel="Loading tournament management…"
        onRetry={refresh}
      >
        {notFound ? (
          <SurfaceCard className="mt-4">
            <EmptyState
              description="This tournament may have been removed or the link may be incorrect."
              icon={Trophy}
              title="Tournament not found"
            />
          </SurfaceCard>
        ) : archive ? (
          <>
            <TournamentHeader archive={archive} />
            {currentParticipant && (
            <TournamentTeamEditor
              canEdit={archive.tournament.status === 'registration'}
              initialTeamName={currentParticipant.selectedTeamName ?? ''}
              playerId={currentPlayerId}
              tournamentId={tournamentId}
              onSaved={(teamName) => {
                setArchive((currentArchive) => currentArchive
                  ? {
                      ...currentArchive,
                      participants: currentArchive.participants.map((participant) =>
                        participant.playerId === currentPlayerId
                          ? { ...participant, selectedTeamName: teamName }
                          : participant,
                      ),
                    }
                  : currentArchive)
              }}
            />
          )}

            {archive.tournament.status === 'completed' && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-panel px-4 py-3">
                <p className="text-xs text-muted">
                  This season is complete and its records are locked.
                </p>
                <Link
                  className="text-xs font-semibold text-accent transition hover:text-white"
                  to={`/history/${tournamentId}`}
                >
                  View season archive
                </Link>
              </div>
            )}

            <nav
              aria-label="Tournament sections"
              className="app-nav-scroll sticky top-0 z-20 -mx-4 mt-6 overflow-x-auto border-b border-line bg-canvas/95 px-4 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8"
            >
              <div className="flex w-max min-w-full gap-1">
                {tabs.map((tab) => (
                  <button
                    aria-current={activeTab === tab.id ? 'page' : undefined}
                    className={`min-h-12 shrink-0 whitespace-nowrap border-b-2 px-2 text-[11px] font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent sm:px-4 sm:text-xs ${
                      activeTab === tab.id
                        ? 'border-accent text-accent'
                        : 'border-transparent text-muted hover:text-white'
                    }`}
                    key={tab.id}
                    onClick={() => setSelectedTab({ tournamentId, tab: tab.id })}
                    type="button"
                  >
                    <span className="md:hidden">
                      {tab.id === 'fixtures'
                        ? 'Matches'
                        : tab.id === 'knockout'
                          ? 'Knockout'
                          : tab.id === 'management'
                            ? 'Manage'
                            : tab.label}
                    </span>
                    <span className="hidden md:inline">{tab.label}</span>
                  </button>
                ))}
              </div>
            </nav>

            <div className="mt-6">
              {activeTab === 'overview' && (
                <TournamentOverview archive={archive} />
              )}
              {activeTab === 'groups' && (
                <TournamentStandingsSection
                  archive={archive}
                  className="mt-0"
                  currentPlayerId={currentPlayerId}
                />
              )}
              {activeTab === 'fixtures' && (
                <TournamentMatchesSection
                  archive={archive}
                  canManage={
                    role === 'admin'
                    && archive.tournament.status !== 'completed'
                  }
                  currentPlayerId={currentPlayerId}
                  onRefresh={refresh}
                />
              )}
              {activeTab === 'knockout' && (
                archive.tournament.format === 'group-stage' ? (
                  <TournamentKnockoutSection
                    archive={archive}
                    canManage={
                      role === 'admin'
                      && archive.tournament.status !== 'completed'
                    }
                    onRefresh={refresh}
                  />
                ) : (
                  <TournamentMatchesSection
                    archive={archive}
                    canManage={
                      role === 'admin'
                      && archive.tournament.status !== 'completed'
                    }
                    currentPlayerId={currentPlayerId}
                    onRefresh={refresh}
                  />
                )
              )}
              {activeTab === 'management' && role === 'admin' && (
                <div className="space-y-4">
                  {archive.tournament.status !== 'completed' && (
                    <SurfaceCard className="p-5 sm:p-6">
                      <div className="flex items-start gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                          <CircleCheck aria-hidden="true" size={17} />
                        </span>
                        <div>
                          <h2 className="text-sm font-semibold text-white">
                            Tournament status
                          </h2>
                          <p className="mt-1 text-xs leading-5 text-muted">
                            Update the season’s setup status.
                          </p>
                        </div>
                      </div>
                      <form
                        className="mt-5 flex flex-wrap items-end gap-3"
                        onSubmit={(event) => void handleStatusSubmit(event)}
                      >
                        <label className="block min-w-52">
                          <span className="mb-2 block text-xs font-medium text-white">
                            Status
                          </span>
                          <select
                            className="auth-input min-h-11 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
                            disabled={statusBusy}
                            onChange={(event) => {
                              const selectedStatus = editableStatuses.find(
                                (status) => status === event.currentTarget.value,
                              )
                              if (selectedStatus) setStatusDraft(selectedStatus)
                            }}
                            value={statusDraft}
                          >
                            {editableStatuses.map((status) => (
                              <option key={status} value={status}>
                                {formatTournamentStatus(status)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <button
                          className="min-h-11 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
                          disabled={statusBusy || statusDraft === archive.tournament.status}
                          type="submit"
                        >
                          {statusBusy ? 'Saving…' : 'Save status'}
                        </button>
                      </form>
                      <div className="mt-3 space-y-3">
                        <FormFeedback kind="error" message={statusError} />
                        <FormFeedback kind="success" message={statusSuccess} />
                      </div>
                    </SurfaceCard>
                  )}

                  <details className="group rounded-2xl border border-line bg-panel">
                    <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
                      <span>
                        <span className="block text-sm font-semibold text-white">
                          Participants and group setup
                        </span>
                        <span className="mt-1 block text-xs text-muted">
                          {archive.participants.length} participants
                          {archive.groups.length > 0
                            ? ` · ${archive.groups.length} groups`
                            : ''}
                        </span>
                      </span>
                      <span className="text-xs font-semibold text-accent group-open:hidden">
                        Manage
                      </span>
                      <span className="hidden text-xs font-semibold text-muted group-open:inline">
                        Close
                      </span>
                    </summary>
                    <div className="border-t border-line p-4 sm:p-5">
                      <section aria-labelledby="roster-heading">
                        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
                          <div>
                            <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
                              REGISTERED PLAYERS
                            </p>
                            <h2 className="mt-1 text-base font-semibold text-white" id="roster-heading">
                              Tournament roster
                            </h2>
                          </div>
                        </div>

                        {canEditRoster && (
                          <RosterEditor
                            archive={archive}
                            onRefresh={refresh}
                            players={players}
                          />
                        )}

                        {rosterHasGroups && (
                          <p className="mb-4 rounded-xl border border-line bg-white/[0.02] p-3 text-xs leading-5 text-muted">
                            The roster is locked because group assignments have been saved.
                            To keep the draw consistent, players can’t be added or removed.
                          </p>
                        )}

                        <TournamentGroupSetup
                          archive={archive}
                          canManage={archive.tournament.status !== 'completed'}
                          canEditRoster={canEditRoster}
                          onConfirmed={refresh}
                        />
                      </section>
                    </div>
                  </details>
                </div>
              )}
            </div>
          </>
        ) : null}
      </AsyncState>
    </>
  )
}

function getDefaultTournamentTab(archive: TournamentArchive): TournamentTab {
  const { tournament } = archive
  if (tournament.status === 'completed') return 'overview'

  const hasKnockoutTab =
    tournament.format === 'group-stage' || tournament.format === 'knockout'
  if (
    hasKnockoutTab
    && (
      tournament.currentStage === 'qualification'
      || tournament.currentStage === 'knockout'
      || archive.matches.some((match) => match.stage !== 'group')
      || (tournament.format === 'knockout' && archive.matches.length > 0)
    )
  ) {
    return 'knockout'
  }

  if (
    (tournament.format === 'group-stage' || tournament.format === 'round-robin')
    && tournament.status === 'in-progress'
    && (
      archive.groups.length > 0
      || archive.matches.some((match) => match.stage === 'group')
      || tournament.fixtureGenerationComplete === true
    )
  ) {
    return 'groups'
  }

  return 'overview'
}

function TournamentHeader({ archive }: { archive: TournamentArchive }) {
  const { tournament } = archive
  const title = tournament.name.includes(String(tournament.year))
    ? tournament.name
    : `${tournament.name} ${tournament.year}`
  const hasGroups =
    tournament.format === 'group-stage'
    || tournament.format === 'round-robin'
  const groupCount = tournament.groupCount ?? archive.groups.length
  const statusTone =
    tournament.status === 'in-progress' ? 'accent' : 'neutral'

  const completedWinner = tournament.status === 'completed'
    ? archive.playersById.get(tournament.winnerId ?? '')?.displayName
    : null
  // const isInProgress = tournament.status === 'in-progress'

  return (
    <header className={`relative overflow-hidden border px-5 py-6 sm:px-7 sm:py-8 ${
      tournament.status === 'completed'
        ? 'champion-glow border-gold/35'
        : 'featured-tournament border-gold/20'
    }`}>
        <>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-0 flex w-[75%] items-center justify-end"
        >
          <img
            alt=""
            className="h-full w-full object-cover object-right opacity-35"
            decoding="async"
            loading="lazy"
            src={tournamentBackdrop}
            style={{
              maskImage:
                'linear-gradient(to right, transparent 0%, black 35%, black 100%)',
              WebkitMaskImage:
                'linear-gradient(to right, transparent 0%, black 35%, black 100%)',
            }}
          />
        </div>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#111a14] via-[#111a14]/85 to-transparent"
          />
        </>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-8 right-3 z-[2] text-[112px] font-black leading-none tracking-[-0.09em] text-white/[0.025] sm:text-[170px]"
      >
        {tournament.year}
      </span>
      <p className="relative z-10 text-[10px] font-black tracking-[0.22em] text-gold">
        COUSINS CUP / {tournament.year}
      </p>
      <div className="relative z-10 mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-3xl font-black leading-[0.95] tracking-[-0.055em] text-white sm:text-[46px]">
            {title}
          </h1>
          {tournament.description && (
            <p className="mt-2 max-w-3xl text-sm leading-6 text-muted">
              {tournament.description}
            </p>
          )}
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Badge tone={statusTone}>{formatTournamentStatus(tournament.status)}</Badge>
          <Badge>{formatTournamentFormat(tournament.format)}</Badge>
        </div>
      </div>
      {completedWinner && (
        <p className="relative z-10 mt-5 border-t border-gold/20 pt-4 text-sm text-white/70">
          Tournament champion <span className="ml-2 font-black text-gold">{completedWinner}</span>
        </p>
      )}
      <p className="relative z-10 mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span>
          {archive.participants.length} {archive.participants.length === 1 ? 'participant' : 'participants'}
        </span>
        {hasGroups && (
          <>
            <span aria-hidden="true">·</span>
            <span>{groupCount} {groupCount === 1 ? 'group' : 'groups'}</span>
          </>
        )}
        <span aria-hidden="true">·</span>
        <span>Current stage: {getCurrentStageLabel(archive)}</span>
      </p>
    </header>
  )
}

function getCurrentStageLabel(archive: TournamentArchive): string {
  const { tournament } = archive
  if (tournament.status === 'completed') return 'Completed'
  if (tournament.currentStage === 'qualification') return 'Qualification'

  const activeMatch = archive.matches.find(
    (match) => match.stage !== 'group' && match.status === 'in-progress',
  ) ?? archive.matches.find(
    (match) => match.stage !== 'group' && match.status === 'scheduled',
  )
  if (activeMatch) return formatMatchStage(activeMatch.stage)

  if (tournament.currentStage === 'knockout') {
    const activeRound = archive.knockoutBracket?.rounds.find((round) =>
      round.matches.some((match) =>
        match.status === 'ready'
        || match.status === 'scheduled'
        || match.status === 'pending',
      ),
    )
    return activeRound
      ? formatMatchStage(activeRound.stage)
      : 'Knockout stage'
  }
  if (tournament.fixtureGenerationComplete) {
    return tournament.format === 'round-robin' ? 'Round robin' : 'Group stage'
  }
  if (archive.matches.length > 0) {
    return formatMatchStage(archive.matches[0]?.stage ?? 'group')
  }
  return tournament.groupSetupComplete ? 'Group stage setup' : 'Setup'
}

function TournamentOverview({ archive }: { archive: TournamentArchive }) {
  const liveMatches = archive.matches.filter((match) => match.status === 'in-progress')
  const finalMatch = archive.matches.find((match) => match.stage === 'final')
  const nonFinalLiveMatches = liveMatches.filter((match) => match.stage !== 'final')
  const completedMatches = archive.matches
    .filter((match) => match.status === 'completed')
    .slice()
    .sort(
      (first, second) =>
        (second.updatedAt?.getTime() ?? 0) - (first.updatedAt?.getTime() ?? 0),
    )
    .slice(0, 3)
  const nextMatches = archive.matches
    .filter((match) => match.status === 'scheduled')
    .slice()
    .sort(
      (first, second) =>
        (first.scheduledAt?.getTime() ?? Number.MAX_SAFE_INTEGER)
        - (second.scheduledAt?.getTime() ?? Number.MAX_SAFE_INTEGER),
    )
    .slice(0, 3)
  const highlights = nonFinalLiveMatches.length > 0
    ? nonFinalLiveMatches.slice(0, 3)
    : nextMatches.length > 0
      ? nextMatches
      : completedMatches

  return (
    <div className="space-y-6">
      {finalMatch && (
        <section aria-labelledby="final-heading">
          <div className="mb-3">
            <p className="text-[10px] font-black tracking-[0.22em] text-gold">
              CHAMPIONSHIP MOMENT
            </p>
            <h2 className="mt-1 text-lg font-bold text-white" id="final-heading">
              The final
            </h2>
          </div>
          <FinalMatchCard
            match={finalMatch}
            playersById={archive.playersById}
            teamBadgePathsById={archive.teamBadgePathsById}
            teamNamesById={archive.teamNamesById}
          />
        </section>
      )}

      {/* Here */}
       <section aria-labelledby="featured-matches-heading">
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
              MATCHDAY
            </p>
            <h2
              className="mt-1 text-base font-semibold text-white"
              id="featured-matches-heading"
            >
              {nonFinalLiveMatches.length > 0
                ? 'Live matches'
                : nextMatches.length > 0
                  ? 'Coming up'
                  : 'Recent results'}
            </h2>
          </div>
        </div>
        {highlights.length > 0 ? (
          <div className="grid gap-3 xl:grid-cols-2">
            {highlights.map((match) => (
              <MatchRow
                key={match.id}
                match={match}
                playersById={archive.playersById}
                teamBadgePathsById={archive.teamBadgePathsById}
                teamNamesById={archive.teamNamesById}
                variant="scoreboard"
              />
            ))}
          </div>
        ) : (
          <SurfaceCard className="p-5 text-sm leading-6 text-muted">
            Fixtures and results will appear here once they are added to the tournament.
          </SurfaceCard>
        )}
      </section>
      <section aria-labelledby="competition-snapshot-heading">
        <div className="mb-3">
          <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
            COMPETITION
          </p>
          <h2
            className="mt-1 text-base font-semibold text-white"
            id="competition-snapshot-heading"
          >
            Tournament snapshot
          </h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <SnapshotMetric
            label="Live now"
            tone={liveMatches.length > 0 ? 'accent' : 'neutral'}
            value={liveMatches.length}
          />
          <SnapshotMetric
            label="Completed"
            value={archive.matches.filter((match) => match.status === 'completed').length}
          />
          <SnapshotMetric
            label="Upcoming"
            value={archive.matches.filter((match) => match.status === 'scheduled').length}
          />
        </div>
      </section>
    </div>
  )
}

function SnapshotMetric({
  label,
  tone = 'neutral',
  value,
}: {
  label: string
  tone?: 'accent' | 'neutral'
  value: number
}) {
  return (
    <SurfaceCard className="p-4">
      <p className="text-[10px] font-semibold tracking-wide text-muted">{label}</p>
      <p className={`mt-2 text-2xl font-semibold tabular-nums ${
        tone === 'accent' && value > 0 ? 'text-accent' : 'text-white'
      }`}>
        {value}
      </p>
    </SurfaceCard>
  )
}

function RosterEditor({
  archive,
  players,
  onRefresh,
}: {
  archive: TournamentArchive
  players: readonly PlayerProfile[]
  onRefresh: () => void
}) {
  const [search, setSearch] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const existingPlayerIds = useMemo(
    () => new Set(archive.participants.map((participant) => participant.playerId)),
    [archive.participants],
  )
  const availablePlayers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    return players.filter((player) => {
      if (existingPlayerIds.has(player.id)) return false
      return !term
        || `${player.displayName} ${player.username}`
          .toLocaleLowerCase()
          .includes(term)
    })
  }, [existingPlayerIds, players, search])

  function togglePlayer(playerId: string) {
    setSelectedIds((current) =>
      current.includes(playerId)
        ? current.filter((id) => id !== playerId)
        : [...current, playerId],
    )
  }

  async function handleAddPlayers(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await addTournamentParticipants(archive.tournament.id, selectedIds)
      setSuccess(
        `${selectedIds.length} ${selectedIds.length === 1 ? 'player' : 'players'} added to the roster.`,
      )
      setSelectedIds([])
      onRefresh()
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SurfaceCard className="p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <CirclePlus aria-hidden="true" size={17} />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-white">Add players</h3>
          <p className="mt-1 text-xs leading-5 text-muted">
            Choose from registered player accounts. This does not send an
            invitation or change anyone’s account.
          </p>
        </div>
      </div>

      <label className="relative mt-5 block">
        <span className="sr-only">Search eligible players</span>
        <input
          className="min-h-10 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none placeholder:text-muted focus:border-accent/50 focus:ring-2 focus:ring-accent/20"
          onChange={(event) => setSearch(event.currentTarget.value)}
          placeholder="Search registered players"
          type="search"
          value={search}
        />
      </label>

      <form className="mt-3" onSubmit={(event) => void handleAddPlayers(event)}>
        {availablePlayers.length > 0 ? (
          <div className="max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line">
            {availablePlayers.map((player) => (
              <label
                className="flex cursor-pointer items-center gap-3 px-3.5 py-3 transition hover:bg-white/[0.03]"
                key={player.id}
              >
                <input
                  checked={selectedIds.includes(player.id)}
                  className="size-4 accent-[#d1ff65]"
                  disabled={busy}
                  onChange={() => togglePlayer(player.id)}
                  type="checkbox"
                />
                <span className="min-w-0">
                  <span className="block truncate text-xs font-medium text-white">
                    {player.displayName}
                  </span>
                  <span className="mt-0.5 block truncate text-[10px] text-muted">
                    @{player.username}
                  </span>
                </span>
              </label>
            ))}
          </div>
        ) : (
          <p className="rounded-xl border border-line bg-ink-950/30 p-4 text-xs leading-5 text-muted">
            {players.length === 0
              ? 'No registered player accounts are available yet.'
              : players.every((player) => existingPlayerIds.has(player.id))
                ? 'Every registered player is already on this tournament roster.'
                : 'No eligible players match that search.'}
          </p>
        )}

        <div className="mt-4 space-y-3">
          <FormFeedback kind="error" message={error} />
          <FormFeedback kind="success" message={success} />
          <button
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy || selectedIds.length === 0}
            type="submit"
          >
            <UsersRound aria-hidden="true" size={15} />
            {busy
              ? 'Adding players…'
              : `Add selected${selectedIds.length ? ` (${selectedIds.length})` : ''}`}
          </button>
        </div>
      </form>
    </SurfaceCard>
  )
}
function TournamentTeamEditor({
  canEdit,
  initialTeamName,
  playerId,
  tournamentId,
  onSaved,
}: {
  canEdit: boolean
  initialTeamName: string
  playerId: string
  tournamentId: string
  onSaved: (teamName: string) => void
}) {
  const [teamName, setTeamName] = useState(initialTeamName)
  useEffect(() => {
  setTeamName(initialTeamName)
  }, [initialTeamName])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  if (!canEdit && !initialTeamName) return null

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const normalizedTeamName = teamName.trim()

    if (!normalizedTeamName || normalizedTeamName.length > 50) {
      setError('Enter a team name between 1 and 50 characters.')
      return
    }

    setBusy(true)
    setError('')
    setSuccess('')

    try {
      await updateTournamentParticipantTeamName(
        tournamentId,
        playerId,
        normalizedTeamName,
      )

      setTeamName(normalizedTeamName)
      setSuccess('Your team has been saved.')
      onSaved(normalizedTeamName)
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SurfaceCard className="mt-4 p-5 sm:p-6">
      <div>
        <h2 className="text-sm font-semibold text-white">
          Your team
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted">
          {canEdit
            ? 'Enter the team you will represent in this tournament. You can change it while registration is open.'
            : 'Your selected team for this tournament.'}
        </p>
      </div>

      {canEdit ? (
        <form
          className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <label className="block min-w-0 flex-1">
            <span className="mb-2 block text-xs font-medium text-white">
              Team name
            </span>

            <input
              autoComplete="off"
              className="auth-input min-h-11 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none placeholder:text-muted focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={busy}
              maxLength={50}
              onChange={(event) => setTeamName(event.currentTarget.value)}
              placeholder="e.g. Brazil or Manchester United"
              required
              type="text"
              value={teamName}
            />
          </label>

          <button
            className="min-h-11 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
            disabled={
              busy
              || !teamName.trim()
              || teamName.trim() === initialTeamName
            }
            type="submit"
          >
            {busy ? 'Saving…' : initialTeamName ? 'Update team' : 'Save team'}
          </button>
        </form>
      ) : (
        <p className="mt-3 text-sm font-medium text-white">
          {initialTeamName}
        </p>
      )}

      <div className="mt-3 space-y-3">
        <FormFeedback kind="error" message={error} />
        <FormFeedback kind="success" message={success} />
      </div>
    </SurfaceCard>
  )
}
