import { Archive, ArrowLeft, Medal, Trophy, UsersRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { AsyncState } from '../components/data/AsyncState'
import { MatchRow } from '../components/data/MatchRow'
import { MetricCard } from '../components/data/MetricCard'
import { TournamentKnockoutSection } from '../components/tournaments/TournamentKnockoutSection'
import { TournamentStandingsSection } from '../components/tournaments/TournamentStandingsSection'
import { Badge } from '../components/ui/Badge'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeading } from '../components/ui/PageHeading'
import { SurfaceCard } from '../components/ui/SurfaceCard'
import {
  getTournamentArchive,
} from '../services/competitionReadService'
import type {
  Standing,
  TournamentArchive,
  TournamentParticipant,
} from '../types/domain'
import {
  formatMatchStage,
  formatTournamentFormat,
  formatTournamentStatus,
} from '../utils/competitionFormat'
import { getAuthErrorMessage } from '../utils/authErrors'

const knockoutStages = [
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
] as const

export function TournamentArchivePage() {
  const { user } = useAuth()
  const { tournamentId } = useParams()
  if (!user) return <Navigate replace to="/login" />
  if (!tournamentId) return <Navigate replace to="/history" />

  return (
    <LoadedTournamentArchive
      currentPlayerId={user.uid}
      key={tournamentId}
      tournamentId={tournamentId}
    />
  )
}

function LoadedTournamentArchive({
  currentPlayerId,
  tournamentId,
}: {
  currentPlayerId: string
  tournamentId: string
}) {
  const [archive, setArchive] = useState<TournamentArchive | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    void getTournamentArchive(tournamentId)
      .then((result) => {
        if (!active) return
        setArchive(result)
        setNotFound(result === null)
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
  }, [tournamentId, reload])

  function handleRetry() {
    setLoading(true)
    setError('')
    setNotFound(false)
    setReload((value) => value + 1)
  }

  const winnerId =
    archive?.tournament.winnerId
    ?? archive?.participants.find((participant) => participant.placement === 1)?.playerId
    ?? null
  const runnerUpId =
    archive?.tournament.runnerUpId
    ?? archive?.participants.find((participant) => participant.placement === 2)?.playerId
    ?? null
  const orderedParticipants = archive
    ? [...archive.participants].sort((first, second) => {
        if (first.placement === null) return second.placement === null ? 0 : 1
        if (second.placement === null) return -1
        return first.placement - second.placement
      })
    : []
  const groupStandings = new Map<string, Standing[]>()
  for (const standing of archive?.standings ?? []) {
    const key = standing.groupId ?? 'overall'
    groupStandings.set(key, [...(groupStandings.get(key) ?? []), standing])
  }
  for (const rows of groupStandings.values()) {
    rows.sort((first, second) => {
      if (first.position !== null && second.position !== null) {
        return first.position - second.position
      }
      if (first.position !== null) return -1
      if (second.position !== null) return 1
      return second.points - first.points || second.goalDifference - first.goalDifference
    })
  }
  const groupNames = new Map(archive?.groups.map((group) => [group.id, group.name]) ?? [])

  return (
    <>
      <Link
        className="mb-6 inline-flex items-center gap-2 text-xs font-semibold text-muted transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        to="/history"
      >
        <ArrowLeft aria-hidden="true" size={15} />
        Tournament history
      </Link>

      <AsyncState
        error={error}
        loading={loading}
        loadingLabel="Loading tournament archive…"
        onRetry={handleRetry}
      >
        {notFound ? (
          <SurfaceCard className="mt-4">
            <EmptyState
              description="This tournament may have been removed or the archive link may be incorrect."
              icon={Archive}
              title="Tournament not found"
            />
          </SurfaceCard>
        ) : archive ? (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <PageHeading
                description={`${archive.tournament.year} · ${formatTournamentFormat(archive.tournament.format)}`}
                eyebrow="SEASON ARCHIVE"
                title={archive.tournament.name}
              />
              <Badge tone={archive.tournament.status === 'completed' ? 'accent' : 'neutral'}>
                {formatTournamentStatus(archive.tournament.status)}
              </Badge>
            </div>

            <section aria-label="Tournament summary" className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                detail="Recorded season champion"
                icon={<Trophy aria-hidden="true" size={16} />}
                label="CHAMPION"
                value={winnerId
                  ? archive.playersById.get(winnerId)?.displayName ?? 'Player details unavailable'
                  : 'Not recorded'}
              />
              <MetricCard
                detail="Recorded second place"
                icon={<Medal aria-hidden="true" size={16} />}
                label="RUNNER-UP"
                value={runnerUpId
                  ? archive.playersById.get(runnerUpId)?.displayName ?? 'Player details unavailable'
                  : 'Not recorded'}
              />
              <MetricCard
                detail="Participant records"
                icon={<UsersRound aria-hidden="true" size={16} />}
                label="PLAYERS"
                value={archive.tournament.participantCount ?? archive.participants.length}
              />
              <MetricCard
                detail="Archived fixture records"
                label="MATCHES"
                value={archive.matches.length}
              />
            </section>

            {archive.tournament.description && (
              <SurfaceCard className="mt-4 p-5 text-sm leading-6 text-muted">
                {archive.tournament.description}
              </SurfaceCard>
            )}

            <div className="mt-8 grid gap-8 xl:grid-cols-[0.85fr_1.15fr]">
              <section aria-labelledby="participants-heading">
                <h2 className="mb-4 text-base font-semibold text-white" id="participants-heading">
                  Participants
                </h2>
                {orderedParticipants.length > 0 ? (
                  <SurfaceCard className="divide-y divide-line">
                    {orderedParticipants.map((participant) => (
                      <ParticipantRow
                        archive={archive}
                        key={participant.playerId}
                        participant={participant}
                      />
                    ))}
                  </SurfaceCard>
                ) : (
                  <SurfaceCard>
                    <EmptyState
                      description="Player placements and team selections will appear here when participant records have been saved."
                      icon={UsersRound}
                      title="No participant records"
                    />
                  </SurfaceCard>
                )}
              </section>

              {archive.tournament.format === 'group-stage'
              || archive.tournament.format === 'round-robin' ? (
                <TournamentStandingsSection
                  archive={archive}
                  className="mt-0"
                  currentPlayerId={currentPlayerId}
                />
              ) : (
                <section aria-labelledby="standings-heading">
                  <h2 className="mb-4 text-base font-semibold text-white" id="standings-heading">
                    Final standings
                  </h2>
                  {groupStandings.size > 0 ? (
                    <div className="space-y-4">
                      {[...groupStandings.entries()]
                        .sort(([first], [second]) => first.localeCompare(second))
                        .map(([groupId, standings]) => (
                          <SurfaceCard className="overflow-hidden" key={groupId}>
                            <h3 className="border-b border-line px-4 py-3 text-xs font-semibold text-white">
                              {groupId === 'overall'
                                ? 'Overall standings'
                                : groupNames.get(groupId) ?? groupId}
                            </h3>
                            <div className="md:overflow-x-auto">
                              <table className="w-full table-fixed text-left text-[11px] md:min-w-[560px] md:table-auto md:text-xs">
                                <thead className="bg-white/[0.02] text-[10px] font-semibold tracking-wide text-muted">
                                  <tr>
                                    <th className="w-9 px-1 py-3 md:w-auto md:px-3">#</th>
                                    <th className="px-1 py-3 md:px-3">Player</th>
                                    <th className="w-8 px-1 py-3 text-center md:w-auto md:px-2">P</th>
                                    <th className="hidden px-2 py-3 text-center md:table-cell">W</th>
                                    <th className="hidden px-2 py-3 text-center md:table-cell">D</th>
                                    <th className="hidden px-2 py-3 text-center md:table-cell">L</th>
                                    <th className="w-10 px-1 py-3 text-center md:w-auto md:px-2">GD</th>
                                    <th className="w-11 px-1 py-3 text-center md:w-auto md:px-3 md:text-right">Pts</th>
                                  </tr>
                                </thead>
                                <tbody className="divide-y divide-line">
                                  {standings.map((standing) => (
                                    <tr key={standing.playerId}>
                                      <td className="px-1 py-3 tabular-nums text-muted md:px-3">
                                        {standing.position ?? '—'}
                                      </td>
                                      <td className="max-w-40 px-1 py-3 font-medium text-white md:px-3">
                                        <span className="block truncate">
                                          {archive.playersById.get(standing.playerId)?.displayName
                                            ?? 'Player details unavailable'}
                                        </span>
                                      </td>
                                      <td className="px-1 py-3 text-center tabular-nums text-muted md:px-2">{standing.played}</td>
                                      <td className="hidden px-2 py-3 text-center tabular-nums text-muted md:table-cell">{standing.wins}</td>
                                      <td className="hidden px-2 py-3 text-center tabular-nums text-muted md:table-cell">{standing.draws}</td>
                                      <td className="hidden px-2 py-3 text-center tabular-nums text-muted md:table-cell">{standing.losses}</td>
                                      <td className="px-1 py-3 text-center tabular-nums text-muted md:px-2">{standing.goalDifference}</td>
                                      <td className="px-1 py-3 text-center font-semibold tabular-nums text-white md:px-3 md:text-right">{standing.points}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </SurfaceCard>
                        ))}
                    </div>
                  ) : (
                    <SurfaceCard>
                      <EmptyState
                        description="The archive does not contain saved final standings for this tournament."
                        icon={Trophy}
                        title="Standings not recorded"
                      />
                    </SurfaceCard>
                  )}
                </section>
              )}
            </div>

            <TournamentKnockoutSection
              archive={archive}
              canManage={false}
              onRefresh={() => setReload((value) => value + 1)}
            />

            {knockoutStages.some((stage) =>
              archive.matches.some((match) => match.stage === stage),
            ) ? (
              <section aria-labelledby="fixtures-heading" className="mt-8">
                <div className="mb-4">
                  <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
                    RESULTS AND FIXTURES
                  </p>
                  <h2
                    className="mt-1 text-base font-semibold text-white"
                    id="fixtures-heading"
                  >
                    Knockout matches
                  </h2>
                </div>
                <div className="space-y-5">
                  {knockoutStages.map((stage) => {
                    const stageMatches = archive.matches
                      .filter((match) => match.stage === stage)
                      .sort(
                        (first, second) =>
                          (first.scheduledAt?.getTime() ?? 0)
                          - (second.scheduledAt?.getTime() ?? 0),
                      )
                    if (stageMatches.length === 0) return null
                    return (
                      <div key={stage}>
                        <h3 className="mb-2 text-xs font-semibold text-muted">
                          {formatMatchStage(stage)}
                        </h3>
                        <div className="space-y-3">
                          {stageMatches.map((match) => (
                            <MatchRow
                              key={match.id}
                              match={match}
                              playersById={archive.playersById}
                              teamNamesById={archive.teamNamesById}
                            />
                          ))}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </section>
            ) : archive.tournament.format === 'knockout' ? (
              <section aria-labelledby="fixtures-heading" className="mt-8">
                <h2
                  className="mb-4 text-base font-semibold text-white"
                  id="fixtures-heading"
                >
                  Tournament matches
                </h2>
                <SurfaceCard>
                  <EmptyState
                    description="No knockout-round fixtures are recorded in this archive."
                    icon={Medal}
                    title="No knockout matches"
                  />
                </SurfaceCard>
              </section>
            ) : null}
          </>
        ) : null}
      </AsyncState>
    </>
  )
}

function ParticipantRow({
  archive,
  participant,
}: {
  archive: TournamentArchive
  participant: TournamentParticipant
}) {
  const player = archive.playersById.get(participant.playerId)
  const teamId = participant.selectedTeamId
  const teamName = teamId
    ? archive.teamNamesById.get(teamId) ?? 'Team details unavailable'
    : null
  const groupName = participant.groupId
    ? archive.groups.find((group) => group.id === participant.groupId)?.name
      ?? participant.groupId
    : null

  return (
    <div className="flex items-center justify-between gap-4 p-4">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-white">
          {player?.displayName ?? 'Player details unavailable'}
        </p>
        <p className="mt-1 truncate text-[11px] text-muted">
          {[groupName, teamName ?? 'Team selection not recorded'].filter(Boolean).join(' · ')}
        </p>
      </div>
      <span className="shrink-0 rounded-full border border-line px-2.5 py-1 text-[10px] font-semibold text-muted">
        {participant.placement ? `#${participant.placement}` : '—'}
      </span>
    </div>
  )
}
