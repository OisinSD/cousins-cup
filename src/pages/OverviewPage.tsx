import { ArrowRight,
  // Bell,
  Goal, Medal, Trophy, UsersRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { AsyncState } from '../components/data/AsyncState'
import { MatchRow } from '../components/data/MatchRow'
import { LiveMatchCard } from '../components/data/LiveMatchCard'
import { MetricCard } from '../components/data/MetricCard'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeading } from '../components/ui/PageHeading'
import { SurfaceCard } from '../components/ui/SurfaceCard'
import { getDashboardData, type DashboardData } from '../services/competitionReadService'
import type { Match,
  MatchStage,
  // Standing,
  Tournament } from '../types/domain'
import { calculatePlayerCareerStats } from '../utils/playerStats'
import {
  formatMatchStage,
  // formatShortDate,
  // formatShortDateTime,
  formatTournamentFormat,
  formatTournamentStatus,
} from '../utils/competitionFormat'
import { getAuthErrorMessage } from '../utils/authErrors'
import featuredTournamentImage from '../assets/FC27.avif'

export function OverviewPage() {
  const { user } = useAuth()
  if (!user) return <Navigate replace to="/login" />

  return <AuthenticatedOverviewPage playerId={user.uid} />
}

function AuthenticatedOverviewPage({ playerId }: { playerId: string }) {
  const { role } = useAuth()
  const [data, setData] = useState<DashboardData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    void getDashboardData(playerId)
      .then((result) => {
        if (active) setData(result)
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
  }, [playerId, reload])

  function handleRetry() {
    setLoading(true)
    setError('')
    setReload((value) => value + 1)
  }

  const stats = data
    ? calculatePlayerCareerStats(playerId, data.matches, data.participations)
    : null
  const participantsByPlayerId = new Map(
    (data?.currentParticipants ?? []).map((participant) => [
      participant.playerId,
      participant,
    ]),
  )

  const participantTeamIds = new Map(
    (data?.currentParticipants ?? []).map((participant) => [
      participant.playerId,
      participant.selectedTeamId,
    ]),
  )

  const matchWithSelectedTeams = (match: Match): Match => ({
    ...match,
    homeTeamId:
      match.homeTeamId ?? participantTeamIds.get(match.homePlayerId) ?? null,
    awayTeamId:
      match.awayTeamId ?? participantTeamIds.get(match.awayPlayerId) ?? null,
  })
  const currentMatches = data?.currentTournamentMatches ?? []
  const activeMatches = sortByScheduledTime(
    (data?.currentTournament ? currentMatches : data?.matches ?? [])
      .filter((match) => match.status === 'in-progress'),
  )
  const scheduleMatches = data?.currentTournament
    ? currentMatches
    : data?.matches ?? []
  const upcomingMatches = sortByScheduledTime(
    scheduleMatches.filter((match) => match.status === 'scheduled'),
  ).slice(0, 4)
  const currentCompletedMatches = currentMatches.filter(
    (match) => match.status === 'completed' && match.score !== null,
  )
  const recentMatches = sortByLatest(
    currentCompletedMatches.length > 0
      ? currentCompletedMatches
      : (data?.matches ?? []).filter(
          (match) => match.status === 'completed' && match.score !== null,
        ),
  ).slice(0, 4)
  // const standings = sortStandings(data?.currentStandings ?? []).slice(0, 5)

  return (
    <>
      <PageHeading
        description="" 
        eyebrow="OVERVIEW PAGE"
        title={data?.profile ? `Cousin Cup 2027` : 'Your tournament hub.'}
      />

      <AsyncState
        error={error}
        loading={loading}
        loadingLabel="Loading your tournament dashboard…"
        onRetry={handleRetry}
      >
        {data && stats ? (
          <div className="mt-8 space-y-8">
            {!data.profile && (
              <div
                className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.05] p-4 text-sm leading-6 text-amber-100"
                role="alert"
              >
                Your account does not have a player profile yet. Contact an
                administrator to have your profile restored.
              </div>
            )}

            <FeaturedTournament
              data={data}
              isAdmin={role === 'admin'}
            />

            <section aria-labelledby="active-matches-heading">
              {activeMatches.length > 0 ? (
                <>
                  <SectionHeading
                    eyebrow="MATCHDAY"
                    id="active-matches-heading"
                    title="Live now"
                    count={activeMatches.length}
                  />
                  <div className="mt-4 grid gap-3 lg:grid-cols-2">
                    {activeMatches.map((match) => (
                      <LiveMatchCard
                        key={match.id}
                        match={matchWithSelectedTeams(match)}
                        participantsByPlayerId={participantsByPlayerId}
                        playersById={data.playersById}
                        teamNamesById={data.teamNamesById}
                        to={getMatchTournamentPath(match, data)}
                      />
                    ))}
                  </div>
                </>
              ) : (
                null
              )}
            </section>

            <section className="grid gap-8 xl:grid-cols-2">
              <div>
                <div className="mb-4 flex items-end justify-between gap-3">
                  <div>
                    {/* <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
                      SEASON SCHEDULE
                    </p> */}
                    <h2 className="mt-1 text-base font-semibold text-white">
                      Upcoming fixtures
                    </h2>
                  </div>
                  {data.currentTournament && (
                    <Link
                      className="text-[11px] font-semibold text-accent hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                      to={getTournamentPath(data.currentTournament)}
                    >
                      Tournament
                    </Link>
                  )}
                </div>
                {upcomingMatches.length > 0 ? (
                  <div className="space-y-3">
                    {upcomingMatches.map((match) => (
                      <MatchRow
                        key={match.id}
                        match={matchWithSelectedTeams(match)}
                        participantsByPlayerId={participantsByPlayerId}
                        playersById={data.playersById}
                        teamNamesById={data.teamNamesById}
                        to={getMatchTournamentPath(match, data)}
                      />
                    ))}
                  </div>
                ) : (
                  <SurfaceCard>
                    <EmptyState
                      description={
                        data.currentTournament
                          ? 'No fixtures lined up just yet. Check back when the schedule is set.'
                          : 'A new season will appear here once it has been created.'
                      }
                      icon={Trophy}
                      title="No upcoming fixtures"
                    />
                  </SurfaceCard>
                )}
              </div>

              <div>
                <div className="mb-4 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
                      RECENT SCORES
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-white">
                      Recent matches
                    </h2>
                  </div>
                  <Link
                    className="text-[11px] font-semibold text-accent hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    to="/history"
                  >
                    Relive past Cups
                  </Link>
                </div>
                {recentMatches.length > 0 ? (
                  <div className="space-y-3">
                    {recentMatches.map((match) => (
                      <MatchRow
                        highlightPlayerId={playerId}
                        key={match.id}
                        match={matchWithSelectedTeams(match)}
                        participantsByPlayerId={participantsByPlayerId}
                        playersById={data.playersById}
                        teamNamesById={data.teamNamesById}
                        to={getMatchTournamentPath(match, data)}
                      />
                    ))}
                  </div>
                ) : (
                  <SurfaceCard>
                    <EmptyState
                      description="Completed games will appear here once results have been saved."
                      icon={Goal}
                      title="No match results yet"
                    />
                  </SurfaceCard>
                )}
              </div>
            </section>

            {/* <section className="grid gap-4 xl:grid-cols-2">
              <StandingsPreview data={data} standings={standings} />
              <Announcements data={data} />
            </section> */}

            <section aria-label="Career statistics" className="space-y-4">
              <div>
                <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
                  YOUR RECORD
                </p>
                <h2 className="mt-1 text-base font-semibold text-white">
                  Career statistics
                </h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                <MetricCard
                  detail="Seasons entered"
                  icon={<Trophy aria-hidden="true" size={16} />}
                  label="TOURNAMENTS"
                  value={stats.totalTournaments}
                />
                <MetricCard
                  detail="First-place finishes"
                  icon={<Medal aria-hidden="true" size={16} />}
                  label="TITLES"
                  value={stats.tournamentWins}
                />
                <MetricCard
                  detail={`${stats.wins}W · ${stats.draws}D · ${stats.losses}L`}
                  icon={<UsersRound aria-hidden="true" size={16} />}
                  label="MATCHES"
                  value={stats.matchesPlayed}
                />
                <MetricCard
                  detail="Of completed matches"
                  label="WIN RATE"
                  value={`${stats.winPercentage}%`}
                />
                <MetricCard
                  detail={`${stats.goalsConceded} conceded`}
                  icon={<Goal aria-hidden="true" size={16} />}
                  label="GOALS SCORED"
                  value={stats.goalsScored}
                />
                <MetricCard
                  detail="Goals scored minus conceded"
                  label="GOAL DIFFERENCE"
                  value={stats.goalDifference > 0 ? `+${stats.goalDifference}` : stats.goalDifference}
                />
              </div>
            </section>
          </div>
        ) : null}
      </AsyncState>
    </>
  )
}

function FeaturedTournament({
  data,
  isAdmin,
}: {
  data: DashboardData
  isAdmin: boolean
}) {
  const tournament = data.currentTournament
  if (!tournament) {
    return (
      <SurfaceCard className="overflow-hidden">
        <EmptyState
          description="When the next Cup is created, it will take centre stage here."
          icon={Trophy}
          title="No Cup just yet"
        />
        <div className="border-t border-line px-5 py-4 text-center">
          <Link
            className="inline-flex items-center gap-2 text-xs font-semibold text-accent transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            to="/tournaments"
          >
            {isAdmin ? 'Create or manage tournaments' : 'Browse tournaments'}
            <ArrowRight aria-hidden="true" size={14} />
          </Link>
        </div>
      </SurfaceCard>
    )
  }

  const completedMatches = data.currentTournamentMatches.filter(
    (match) => match.status === 'completed' && match.score !== null,
  ).length
  const totalMatches = data.currentTournamentMatches.length
  const progress = totalMatches > 0
    ? Math.round((completedMatches / totalMatches) * 100)
    : null
  const stage = getCurrentStage(tournament, data.currentTournamentMatches)
  const destination = getTournamentPath(tournament)

  return (
    <div className="space-y-3">
      <Link
        aria-label={`Open tournament: ${tournament.name}`}
        className="group block overflow-hidden rounded-2xl border border-gold/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        to={destination}
      >
        <div className="featured-tournament relative min-h-[280px] overflow-hidden p-5 transition duration-200 group-hover:border-gold/50 sm:min-h-[310px] sm:p-8 motion-reduce:transition-none">
          {/* <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-0 flex w-[58%] items-center justify-center sm:w-[48%]"
          >
            <img
              alt=""
              className="max-h-full max-w-full object-contain opacity-30 mix-blend-screen"
              decoding="async"
              src={featuredTournamentImage}
            />
          </div> */}

          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden"
          >
            <img
              alt=""
              className="h-full w-[100%] object-cover object-center opacity-20"
              decoding="async"
              src={featuredTournamentImage}
            />
          </div>

          <div
            aria-hidden="true"
            className="featured-tournament-overlay pointer-events-none absolute inset-0 z-[1]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-10 right-2 z-[2] text-[132px] font-black  tracking-[-0.09em] text-white/[0.025] sm:right-5 sm:text-[180px]"
          >
            {tournament.year}
          </span>
          <div className="relative z-10">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[10px] font-black tracking-[0.22em] text-gold">
                {tournament.status === 'completed'
                  ? 'LATEST COMPLETED TOURNAMENT'
                  : 'FEATURED TOURNAMENT'}
              </p>
              <span className={`border px-3 py-1 text-[10px] font-bold tracking-[0.08em] ${
                tournament.status === 'completed'
                  ? 'border-gold/30 bg-gold/10 text-gold'
                  : tournament.status === 'in-progress'
                    ? 'border-live/30 bg-live/10 text-white'
                    : 'border-white/10 bg-white/[0.04] text-white'
              }`}>
                {formatTournamentStatus(tournament.status)}
              </span>
            </div>

            <div className="mt-5 flex flex-wrap items-end justify-between gap-4 sm:mt-7 sm:gap-5">
              <div>
                <p className="text-[11px] font-bold tracking-[0.22em] text-white/55">
                  {tournament.year}
                </p>
                <h2 className="mt-2 max-w-3xl text-3xl font-black leading-[0.95] tracking-[-0.055em] text-white sm:text-6xl">
                  {tournament.name}
                </h2>
                <p className="mt-4 text-xs font-semibold tracking-[0.08em] text-white/65">
                  {formatTournamentFormat(tournament.format)}
                </p>
                {tournament.description && (
                  <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
                    {tournament.description}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <span className="hidden text-right text-[10px] font-bold tracking-[0.14em] text-gold sm:block">
                  {tournament.status === 'completed' ? 'VIEW' : 'ENTER'}
                  <br />
                  TOURNAMENT
                </span>
                <span className="grid size-12 shrink-0 place-items-center border border-gold/35 bg-gold text-ink-950 transition group-hover:translate-x-1">
                  <ArrowRight aria-hidden="true" size={21} />
                </span>
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-gold/15 pt-4 sm:mt-7 sm:grid-cols-4 sm:pt-5">
              <SummaryMetric
                label="Players"
                value={data.participantCount === null ? 'Not recorded' : data.participantCount}
              />
              <SummaryMetric label="Groups" value={data.currentGroups.length || 'None yet'} />
              <SummaryMetric label="Current stage" value={stage} />
              <SummaryMetric
                label="Fixtures"
                value={
                  totalMatches > 0
                    ? `${completedMatches} complete · ${totalMatches - completedMatches} remaining`
                    : 'Not generated'
                }
              />
            </dl>

            {totalMatches > 0 ? (
              <div className="mt-5">
                <div className="mb-2 flex items-center justify-between text-[10px] text-muted">
                  <span>Tournament progress</span>
                  <span>{progress}%</span>
                </div>
                <div
                  aria-label={`${progress}% of tournament fixtures completed`}
                  aria-valuemax={100}
                  aria-valuemin={0}
                  aria-valuenow={progress ?? 0}
                  className="h-1.5 overflow-hidden rounded-full bg-white/[0.08]"
                  role="progressbar"
                >
                  <div
                    className="h-full rounded-full bg-accent transition-[width]"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            ) : (
              <p className="mt-5 border-t border-line/80 pt-4 text-xs leading-5 text-muted">
                Fixtures have not been generated for this tournament yet.
              </p>
            )}

            {tournament.status === 'completed' && (
              <p className="mt-4 text-xs font-medium text-white">
                Winner:{' '}
                <span className="text-accent">
                  {data.tournamentWinner?.displayName ?? 'Winner not recorded'}
                </span>
              </p>
            )}
          </div>
        </div>
      </Link>

      {tournament.status === 'completed' && isAdmin && (
        <p className="rounded-2xl border border-line bg-white/[0.02] px-4 py-3 text-xs leading-5 text-muted">
          There is no active or upcoming tournament.{' '}
          <Link
            className="font-semibold text-accent hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            to="/tournaments"
          >
            Create the next season
          </Link>
          .
        </p>
      )}
    </div>
  )
}

function SummaryMetric({
  label,
  value,
}: {
  label: string
  value: string | number
}) {
  return (
    <div className="min-w-0">
      <dt className="text-[10px] font-medium text-muted">{label}</dt>
      <dd className="mt-1 truncate text-sm font-semibold text-white">{value}</dd>
    </div>
  )
}

function SectionHeading({
  eyebrow,
  id,
  title,
  count,
}: {
  eyebrow: string
  id: string
  title: string
  count?: number
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div>
        <p className="text-[10px] font-bold tracking-[0.16em] text-muted">{eyebrow}</p>
        <h2 className="mt-1 text-base font-semibold text-white" id={id}>{title}</h2>
      </div>
      {count !== undefined && (
        <span className="rounded-full border border-line px-2.5 py-1 text-[10px] font-semibold tabular-nums text-muted">
          {count}
        </span>
      )}
    </div>
  )
}

// function StandingsPreview({
//   data,
//   standings,
// }: {
//   data: DashboardData
//   standings: Standing[]
// }) {
  // const groupNames = new Map(data.currentGroups.map((group) => [group.id, group.name]))

  // return (
  //   <SurfaceCard className="p-5 sm:p-6">
  //     <div className="flex items-start justify-between gap-3">
  //       <div>
  //         <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
  //           TOURNAMENT SNAPSHOT
  //         </p>
  //         <h2 className="mt-1 text-base font-semibold text-white">
  //           Current standings
  //         </h2>
  //       </div>
  //       <UsersRound aria-hidden="true" className="mt-1 text-accent" size={17} />
  //     </div>

  //     {standings.length > 0 ? (
  //       <ol className="mt-4 divide-y divide-line">
  //         {standings.map((standing, index) => {
  //           const player = data.playersById.get(standing.playerId)
  //           const groupLabel = standing.groupId
  //             ? groupNames.get(standing.groupId) ?? 'Group'
  //             : 'Overall'
  //           return (
  //             <li
  //               className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0"
  //               key={`${standing.groupId ?? 'overall'}-${standing.playerId}`}
  //             >
  //               <div className="flex min-w-0 items-center gap-3">
  //                 <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-white/[0.04] text-[10px] font-semibold tabular-nums text-muted">
  //                   {standing.position ?? index + 1}
  //                 </span>
  //                 <div className="min-w-0">
  //                   <p className="truncate text-xs font-semibold text-white">
  //                     {player?.displayName ?? 'Player details unavailable'}
  //                   </p>
  //                   <p className="mt-0.5 text-[10px] text-muted">{groupLabel}</p>
  //                 </div>
  //               </div>
  //               <div className="shrink-0 text-right">
  //                 <p className="text-xs font-semibold tabular-nums text-white">
  //                   {standing.points} pts
  //                 </p>
  //                 {standing.updatedAt && (
  //                   <time
  //                     className="mt-0.5 block text-[9px] text-muted"
  //                     dateTime={standing.updatedAt.toISOString()}
  //                   >
  //                     Updated {formatShortDateTime(standing.updatedAt)}
  //                   </time>
  //                 )}
  //               </div>
  //             </li>
  //           )
  //         })}
  //       </ol>
  //     ) : (
  //       <p className="mt-4 text-xs leading-5 text-muted">
  //         No standings have been saved for this tournament yet.
  //       </p>
  //     )}
  //     {!data.currentTournament && (
  //       <p className="mt-4 text-[10px] leading-4 text-muted">
  //         Standings will appear here when a tournament is selected.
  //       </p>
  //     )}
  //   </SurfaceCard>
  // )
// }

// function Announcements({ data }: { data: DashboardData }) {
//   return (
//     <SurfaceCard className="p-5 sm:p-6">
//       <div className="flex items-center gap-3">
//         <span className="grid size-9 place-items-center rounded-xl bg-accent/10 text-accent">
//           <Bell aria-hidden="true" size={17} />
//         </span>
//         <div>
//           <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
//             LATEST UPDATES
//           </p>
//           <h2 className="mt-1 text-sm font-semibold text-white">Announcements</h2>
//         </div>
//       </div>
//       {data.announcements.length > 0 ? (
//         <ul className="mt-4 divide-y divide-line">
//           {data.announcements.map((announcement) => (
//             <li className="py-3 first:pt-0 last:pb-0" key={announcement.id}>
//               <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
//                 <h3 className="text-xs font-semibold text-white">{announcement.title}</h3>
//                 <time
//                   className="text-[10px] text-muted"
//                   dateTime={announcement.createdAt.toISOString()}
//                 >
//                   {formatShortDate(announcement.createdAt)}
//                 </time>
//               </div>
//               <p className="mt-1 text-xs leading-5 text-muted">{announcement.body}</p>
//             </li>
//           ))}
//         </ul>
//       ) : (
//         <p className="mt-4 text-xs leading-5 text-muted">
//           There are no announcements yet.
//         </p>
//       )}
//     </SurfaceCard>
//   )
// }

function getCurrentStage(
  tournament: Tournament,
  matches: readonly Match[],
): string {
  if (tournament.status === 'completed') return 'Completed'
  if (tournament.currentStage === 'qualification') return 'Qualification'
  if (tournament.currentStage === 'knockout') return 'Knockout'
  if (tournament.currentStage?.trim()) return tournament.currentStage

  const inProgressMatch = matches.find((match) => match.status === 'in-progress')
  const nextMatch = inProgressMatch ?? matches
    .filter((match) => match.status !== 'completed')
    .slice()
    .sort((first, second) => stageOrder[first.stage] - stageOrder[second.stage])[0]
  return nextMatch ? formatMatchStage(nextMatch.stage) : 'Not started'
}

function getTournamentPath(tournament: Tournament): string {
  return tournament.status === 'completed'
    ? `/history/${tournament.id}`
    : `/tournaments/${tournament.id}`
}

function getMatchTournamentPath(match: Match, data: DashboardData): string {
  const tournament =
    data.currentTournament?.id === match.tournamentId
      ? data.currentTournament
      : data.participations.find(
          (participation) => participation.tournamentId === match.tournamentId,
        )?.tournament
  return tournament
    ? getTournamentPath(tournament)
    : match.status === 'completed'
      ? `/history/${match.tournamentId}`
      : `/tournaments/${match.tournamentId}`
}

function sortByScheduledTime(matches: readonly Match[]): Match[] {
  return matches.slice().sort(
    (first, second) =>
      (first.scheduledAt?.getTime() ?? Number.MAX_SAFE_INTEGER)
      - (second.scheduledAt?.getTime() ?? Number.MAX_SAFE_INTEGER),
  )
}

function sortByLatest(matches: readonly Match[]): Match[] {
  return matches.slice().sort(
    (first, second) =>
      (second.scheduledAt?.getTime() ?? second.updatedAt?.getTime() ?? 0)
      - (first.scheduledAt?.getTime() ?? first.updatedAt?.getTime() ?? 0),
  )
}

// function sortStandings(standings: readonly Standing[]): Standing[] {
//   return standings.slice().sort((first, second) => {
//     const firstUpdatedAt = first.updatedAt?.getTime() ?? 0
//     const secondUpdatedAt = second.updatedAt?.getTime() ?? 0
//     if (firstUpdatedAt !== secondUpdatedAt) return secondUpdatedAt - firstUpdatedAt
//     if (first.groupId !== second.groupId) {
//       return (first.groupId ?? '').localeCompare(second.groupId ?? '')
//     }
//     if (first.position !== null && second.position !== null) {
//       return first.position - second.position
//     }
//     if (first.position !== null) return -1
//     if (second.position !== null) return 1
//     return second.points - first.points || second.goalDifference - first.goalDifference
//   })
// }

const stageOrder: Record<MatchStage, number> = {
  group: 0,
  'qualification-playoff': 1,
  'round-of-1024': 2,
  'round-of-512': 3,
  'round-of-256': 4,
  'round-of-128': 5,
  'round-of-64': 6,
  'round-of-32': 7,
  'round-of-16': 8,
  'quarter-final': 9,
  'semi-final': 10,
  'third-place': 11,
  final: 12,
}
