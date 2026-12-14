import { ArrowLeft, Medal, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { AsyncState } from '../components/data/AsyncState'
import { MatchRow } from '../components/data/MatchRow'
import { MetricCard } from '../components/data/MetricCard'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeading } from '../components/ui/PageHeading'
import { SurfaceCard } from '../components/ui/SurfaceCard'
import {
  getPlayerPageData,
  type PlayerPageData,
} from '../services/competitionReadService'
import { formatShortDate } from '../utils/competitionFormat'
import { getAuthErrorMessage } from '../utils/authErrors'
import { calculatePlayerCareerStats } from '../utils/playerStats'

export function PlayerProfilePage() {
  const { user } = useAuth()
  const { playerId } = useParams()
  if (!user) return <Navigate replace to="/login" />
  if (!playerId) return <Navigate replace to="/players" />

  return <LoadedPlayerProfilePage key={playerId} playerId={playerId} />
}

function LoadedPlayerProfilePage({ playerId }: { playerId: string }) {
  const [data, setData] = useState<PlayerPageData | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    void getPlayerPageData(playerId)
      .then((result) => {
        if (!active) return
        setData(result)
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
  }, [playerId, reload])

  function handleRetry() {
    setLoading(true)
    setError('')
    setNotFound(false)
    setReload((value) => value + 1)
  }

  const stats = data
    ? calculatePlayerCareerStats(playerId, data.matches, data.participations)
    : null
  const recentMatches = data?.matches
    .filter((match) => match.status === 'completed' && match.score !== null)
    .sort(
      (first, second) =>
        (second.scheduledAt?.getTime() ?? second.updatedAt?.getTime() ?? 0)
        - (first.scheduledAt?.getTime() ?? first.updatedAt?.getTime() ?? 0),
    )
    .slice(0, 8) ?? []
  const achievements = data?.participations
    .filter((participation) => participation.placement === 1 || participation.placement === 2)
    .sort((first, second) => second.tournament.year - first.tournament.year) ?? []
  const tournamentHistory = data?.participations
    .slice()
    .sort((first, second) => second.tournament.year - first.tournament.year) ?? []

  return (
    <>
      <Link
        className="mb-6 inline-flex items-center gap-2 text-xs font-semibold text-muted transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        to="/players"
      >
        <ArrowLeft aria-hidden="true" size={15} />
        All players
      </Link>

      <AsyncState
        error={error}
        loading={loading}
        loadingLabel="Loading player career…"
        onRetry={handleRetry}
      >
        {notFound ? (
          <SurfaceCard className="mt-4">
            <EmptyState
              description="This player profile may have been removed or the link may be incorrect."
              icon={Trophy}
              title="Player not found"
            />
          </SurfaceCard>
        ) : data && stats ? (
          <>
            <PageHeading
              description={`@${data.profile.username} · Member since ${formatShortDate(data.profile.joinedAt)}`}
              eyebrow="PLAYER CAREER"
              title={data.profile.displayName}
            />

            <section
              aria-label={`${data.profile.displayName} career statistics`}
              className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
            >
              <MetricCard detail="Seasons entered" label="TOURNAMENTS" value={stats.totalTournaments} />
              <MetricCard
                detail="First-place finishes"
                icon={<Trophy aria-hidden="true" size={16} />}
                label="TITLES"
                value={stats.tournamentWins}
              />
              <MetricCard
                detail={`${stats.wins}W · ${stats.draws}D · ${stats.losses}L`}
                label="MATCHES"
                value={stats.matchesPlayed}
              />
              <MetricCard detail="Of completed matches" label="WIN RATE" value={`${stats.winPercentage}%`} />
              <MetricCard
                detail={`${stats.goalsConceded} conceded`}
                label="GOALS SCORED"
                value={stats.goalsScored}
              />
              <MetricCard
                detail="Goals scored minus conceded"
                label="GOAL DIFFERENCE"
                value={stats.goalDifference > 0 ? `+${stats.goalDifference}` : stats.goalDifference}
              />
            </section>

            <div className="mt-8 grid gap-8 xl:grid-cols-[0.8fr_1.2fr]">
              <section aria-labelledby="achievement-heading">
                <div className="mb-4 flex items-center gap-2">
                  <Medal aria-hidden="true" className="text-accent" size={17} />
                  <h2 className="text-base font-semibold text-white" id="achievement-heading">
                    Podium finishes
                  </h2>
                </div>
                {achievements.length > 0 ? (
                  <div className="space-y-3">
                    {achievements.map((achievement) => (
                      <Link
                        className="block rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        key={achievement.tournamentId}
                        to={`/history/${achievement.tournamentId}`}
                      >
                        <SurfaceCard className="flex items-center justify-between gap-4 p-4 transition hover:border-white/20 hover:bg-white/[0.04]">
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold text-white">
                              {achievement.tournament.name}
                            </span>
                            <span className="mt-1 block text-xs text-muted">
                              {achievement.tournament.year}
                            </span>
                          </span>
                          <span className="shrink-0 rounded-full border border-accent/20 bg-accent/10 px-2.5 py-1 text-[10px] font-semibold text-accent">
                            {achievement.placement === 1 ? 'Champion' : 'Runner-up'}
                          </span>
                        </SurfaceCard>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <SurfaceCard>
                    <EmptyState
                      description="A podium finish will appear here when an archived tournament records a final placement."
                      icon={Medal}
                      title="No podium finishes recorded"
                    />
                  </SurfaceCard>
                )}

                <div className="mb-4 mt-8 flex items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-white">
                    Tournament history
                  </h2>
                  <Link className="text-[11px] font-semibold text-accent hover:text-white" to="/history">
                    All seasons
                  </Link>
                </div>
                {tournamentHistory.length > 0 ? (
                  <div className="space-y-2">
                    {tournamentHistory.map((participation) => (
                      <Link
                        className="flex items-center justify-between gap-3 rounded-xl border border-line bg-panel px-4 py-3 outline-none transition hover:border-white/20 focus-visible:ring-2 focus-visible:ring-accent"
                        key={participation.tournamentId}
                        to={`/history/${participation.tournamentId}`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold text-white">
                            {participation.tournament.name}
                          </span>
                          <span className="mt-1 block text-[10px] text-muted">
                            {participation.tournament.year}
                          </span>
                        </span>
                        <span className="shrink-0 text-[10px] text-muted">
                          {participation.placement
                            ? `Place ${participation.placement}`
                            : 'Placement not recorded'}
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <SurfaceCard>
                    <EmptyState
                      description="Tournament appearances are listed once the player's participation is recorded."
                      icon={Trophy}
                      title="No tournament appearances yet"
                    />
                  </SurfaceCard>
                )}
              </section>

              <section aria-labelledby="results-heading">
                <div className="mb-4 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
                      COMPLETED FIXTURES
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-white" id="results-heading">
                      Recent results
                    </h2>
                  </div>
                </div>
                {recentMatches.length > 0 && data ? (
                  <div className="space-y-3">
                    {recentMatches.map((match) => (
                      <MatchRow
                        highlightPlayerId={playerId}
                        key={match.id}
                        match={match}
                        playersById={data.playersById}
                        teamNamesById={data.teamNamesById}
                      />
                    ))}
                  </div>
                ) : (
                  <SurfaceCard>
                    <EmptyState
                      description="Completed match results will appear here once they are saved."
                      icon={Trophy}
                      title="No match results yet"
                    />
                  </SurfaceCard>
                )}
              </section>
            </div>
          </>
        ) : null}
      </AsyncState>
    </>
  )
}
