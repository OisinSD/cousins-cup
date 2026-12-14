import { BarChart3, Goal, Medal, Trophy, UsersRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AsyncState } from '../components/data/AsyncState'
import { MetricCard } from '../components/data/MetricCard'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeading } from '../components/ui/PageHeading'
import { SurfaceCard } from '../components/ui/SurfaceCard'
import {
  getRecordsData,
  type RecordsData,
} from '../services/competitionReadService'
import {
  buildPlayerRecords,
  calculateSeasonGoalTotals,
  getRecordMetricValue,
  rankPlayerRecords,
  type PlayerRecord,
  type RecordCategory,
} from '../utils/records'
import { getAuthErrorMessage } from '../utils/authErrors'

const categories: readonly {
  id: RecordCategory
  label: string
}[] = [
  { id: 'titles', label: 'Tournament titles' },
  { id: 'wins', label: 'Match wins' },
  { id: 'goals', label: 'Goals scored' },
  { id: 'winRate', label: 'Win rate' },
]

const categoryLabels: Record<RecordCategory, string> = {
  titles: 'Tournament titles',
  wins: 'Match wins',
  goals: 'Goals scored',
  winRate: 'Win rate',
}

export function RecordsPage() {
  const [data, setData] = useState<RecordsData | null>(null)
  const [category, setCategory] = useState<RecordCategory>('titles')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    void getRecordsData()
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
  }, [reload])

  function handleRetry() {
    setLoading(true)
    setError('')
    setReload((value) => value + 1)
  }

  const records = useMemo(
    () =>
      data
        ? buildPlayerRecords(data.players, data.matches, data.participations)
        : [],
    [data],
  )
  const rankedRecords = useMemo(
    () => rankPlayerRecords(records, category),
    [category, records],
  )
  const seasonGoals = useMemo(
    () =>
      data
        ? calculateSeasonGoalTotals(data.matches, data.tournaments)
        : [],
    [data],
  )
  const completedMatches =
    data?.matches.filter((match) => match.score !== null) ?? []
  const totalGoals = completedMatches.reduce(
    (total, match) => total + (match.score?.home ?? 0) + (match.score?.away ?? 0),
    0,
  )
  const playersWithResults = records.filter(
    (record) => record.stats.matchesPlayed > 0,
  ).length
  const titlesRecorded =
    data?.participations.filter((participation) => participation.placement === 1)
      .length ?? 0

  return (
    <>
      <PageHeading
        description="All-time player rankings and season trends, calculated from saved tournament results."
        eyebrow="NUMBERS THAT TELL THE STORY"
        title="Records"
      />

      <AsyncState
        error={error}
        loading={loading}
        loadingLabel="Loading Cousins Cup records…"
        onRetry={handleRetry}
      >
        {data && (
          <div className="mt-8 space-y-8">
            <p className="text-xs leading-5 text-muted">
              Rankings use completed, scored fixtures and recorded tournament
              placements. Unrecorded results are not estimated.
            </p>

            <section
              aria-label="All-time statistics"
              className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
            >
              <MetricCard
                detail="Completed with a saved score"
                icon={<Goal aria-hidden="true" size={16} />}
                label="COMPLETED FIXTURES"
                value={completedMatches.length}
              />
              <MetricCard
                detail="Across all recorded fixtures"
                icon={<BarChart3 aria-hidden="true" size={16} />}
                label="GOALS SCORED"
                value={totalGoals}
              />
              <MetricCard
                detail="With at least one completed match"
                icon={<UsersRound aria-hidden="true" size={16} />}
                label="PLAYERS ON THE BOARD"
                value={playersWithResults}
              />
              <MetricCard
                detail="From recorded first-place finishes"
                icon={<Trophy aria-hidden="true" size={16} />}
                label="TITLES RECORDED"
                value={titlesRecorded}
              />
            </section>

            <section aria-labelledby="leaderboard-heading">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
                    ALL-TIME RANKINGS
                  </p>
                  <h2
                    className="mt-1 text-base font-semibold text-white"
                    id="leaderboard-heading"
                  >
                    Player leaderboard
                  </h2>
                </div>
                <fieldset className="min-w-0">
                  <legend className="sr-only">Choose leaderboard metric</legend>
                  <div className="flex max-w-full flex-wrap gap-2">
                    {categories.map((option) => (
                      <button
                        aria-pressed={category === option.id}
                        className={`min-h-9 rounded-lg border px-3 text-[11px] font-semibold outline-none transition focus-visible:ring-2 focus-visible:ring-accent ${
                          category === option.id
                            ? 'border-accent/30 bg-accent/10 text-accent'
                            : 'border-line text-muted hover:text-white'
                        }`}
                        key={option.id}
                        onClick={() => setCategory(option.id)}
                        type="button"
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </div>

              <SurfaceCard className="p-4 sm:p-5">
                <p className="sr-only" role="status">
                  Showing {rankedRecords.length} players ranked by{' '}
                  {categoryLabels[category]}.
                </p>
                <p className="mb-3 text-[11px] text-muted">
                  Ranked by {categoryLabels[category].toLocaleLowerCase()}
                  {category === 'winRate' ? ' across completed matches' : ''}
                </p>
                {rankedRecords.length > 0 ? (
                  <ol
                    aria-label={`${categoryLabels[category]} leaderboard`}
                    className="divide-y divide-line"
                  >
                    {rankedRecords.slice(0, 10).map((record, index) => {
                      const value = getRecordMetricValue(record, category)
                      const previousRecord =
                        index > 0 ? rankedRecords[index - 1] : undefined
                      const previousValue = previousRecord
                        ? getRecordMetricValue(previousRecord, category)
                        : null
                      const previousRank =
                        index > 0
                          ? rankedRecords
                              .slice(0, index)
                              .findIndex(
                                (previous) =>
                                  getRecordMetricValue(previous, category) === value,
                              )
                          : -1
                      const rank =
                        previousValue === value ? previousRank + 1 : index + 1

                      return (
                        <LeaderboardRow
                          category={category}
                          key={record.player.id}
                          rank={rank}
                          record={record}
                        />
                      )
                    })}
                  </ol>
                ) : (
                  <EmptyState
                    description="This leaderboard will fill in when Cousins Cup results or placements are recorded."
                    icon={Medal}
                    title="No ranked records yet"
                  />
                )}
              </SurfaceCard>
            </section>

            <section aria-labelledby="charts-heading">
              <div className="mb-4">
                <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
                  SEASON TRENDS
                </p>
                <h2
                  className="mt-1 text-base font-semibold text-white"
                  id="charts-heading"
                >
                  Tournament charts
                </h2>
              </div>
              <div className="grid gap-4 xl:grid-cols-3">
                <LeaderboardChart category="titles" records={records} />
                <LeaderboardChart category="wins" records={records} />
                <LeaderboardChart category="goals" records={records} />
              </div>
              <SeasonGoalsChart seasonGoals={seasonGoals} />
            </section>
          </div>
        )}
      </AsyncState>
    </>
  )
}

function LeaderboardRow({
  category,
  rank,
  record,
}: {
  category: RecordCategory
  rank: number
  record: PlayerRecord
}) {
  const value = getRecordMetricValue(record, category)
  const formattedValue =
    category === 'winRate'
      ? `${value.toFixed(1)}%`
      : value.toLocaleString()

  return (
    <li className="flex items-center gap-3 py-3 first:pt-1 last:pb-1">
      <span
        aria-label={`Rank ${rank}`}
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/[0.04] text-xs font-semibold text-muted"
      >
        {rank}
      </span>
      <Link
        className="min-w-0 flex-1 truncate text-sm font-semibold text-white outline-none hover:text-accent focus-visible:ring-2 focus-visible:ring-accent"
        to={`/players/${record.player.id}`}
      >
        {record.player.displayName}
      </Link>
      <span className="shrink-0 text-right">
        <span className="block text-sm font-semibold tabular-nums text-white">
          {formattedValue}
        </span>
        <span className="block text-[10px] text-muted">
          {category === 'winRate'
            ? `${record.stats.matchesPlayed} matches`
            : category === 'titles'
              ? 'titles'
              : 'matches played'}
        </span>
      </span>
    </li>
  )
}

function LeaderboardChart({
  category,
  records,
}: {
  category: Extract<RecordCategory, 'titles' | 'wins' | 'goals'>
  records: readonly PlayerRecord[]
}) {
  const leaders = rankPlayerRecords(records, category).slice(0, 5)
  const maxValue = Math.max(
    1,
    ...leaders.map((record) => getRecordMetricValue(record, category)),
  )

  return (
    <SurfaceCard className="p-4 sm:p-5">
      <figure>
        <figcaption className="mb-4 text-sm font-semibold text-white">
          Top players · {categoryLabels[category].toLocaleLowerCase()}
        </figcaption>
        {leaders.length > 0 ? (
          <ol
            aria-label={`Top five players by ${categoryLabels[category].toLocaleLowerCase()}`}
            className="space-y-4"
          >
            {leaders.map((record) => {
              const value = getRecordMetricValue(record, category)
              return (
                <li key={record.player.id}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                    <Link
                      className="min-w-0 truncate font-medium text-white outline-none hover:text-accent focus-visible:ring-2 focus-visible:ring-accent"
                      to={`/players/${record.player.id}`}
                    >
                      {record.player.displayName}
                    </Link>
                    <span className="shrink-0 tabular-nums text-muted">
                      {value.toLocaleString()}
                    </span>
                  </div>
                  <div
                    aria-hidden="true"
                    className="h-2 overflow-hidden rounded-full bg-white/[0.06]"
                  >
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${(value / maxValue) * 100}%` }}
                    />
                  </div>
                </li>
              )
            })}
          </ol>
        ) : (
          <p className="text-xs leading-5 text-muted">
            No {categoryLabels[category].toLocaleLowerCase()} have been recorded.
          </p>
        )}
      </figure>
    </SurfaceCard>
  )
}

function SeasonGoalsChart({
  seasonGoals,
}: {
  seasonGoals: readonly { year: number; goals: number }[]
}) {
  const visibleSeasons = seasonGoals.slice(-6)
  if (visibleSeasons.length === 0) {
    return (
      <SurfaceCard className="mt-4">
        <EmptyState
          description="Goals by season will appear after completed fixtures have scores and belong to a tournament year."
          icon={BarChart3}
          title="No season trend yet"
        />
      </SurfaceCard>
    )
  }

  const left = 44
  const right = 612
  const top = 26
  const bottom = 184
  const maximum = Math.max(1, ...visibleSeasons.map((season) => season.goals))
  const points = visibleSeasons.map((season, index) => {
    const x =
      visibleSeasons.length === 1
        ? (left + right) / 2
        : left + (index * (right - left)) / (visibleSeasons.length - 1)
    const y = bottom - (season.goals / maximum) * (bottom - top)
    return { ...season, x, y }
  })

  return (
    <SurfaceCard className="mt-4 p-4 sm:p-6">
      <figure>
        <figcaption>
          <h3 className="text-sm font-semibold text-white">
            Goals across seasons
          </h3>
          <p className="mt-1 text-xs text-muted">
            Total goals in completed fixtures, by tournament year · latest six
            seasons
          </p>
        </figcaption>
        <svg
          aria-describedby="season-goals-description"
          aria-labelledby="season-goals-title"
          className="mt-3 block h-auto w-full"
          role="img"
          viewBox="0 0 640 230"
        >
          <title id="season-goals-title">Goals scored across tournament seasons</title>
          <desc id="season-goals-description">
            {points
              .map((point) => `${point.year}: ${point.goals} goals`)
              .join('; ')}
          </desc>
          <line
            stroke="#26332d"
            strokeWidth="1"
            x1={left}
            x2={right}
            y1={bottom}
            y2={bottom}
          />
          <line
            stroke="#26332d"
            strokeDasharray="4 5"
            strokeWidth="1"
            x1={left}
            x2={right}
            y1={top}
            y2={top}
          />
          <text fill="#93a199" fontSize="11" textAnchor="end" x={left - 8} y={top + 4}>
            {maximum}
          </text>
          <text fill="#93a199" fontSize="11" textAnchor="end" x={left - 8} y={bottom + 4}>
            0
          </text>
          <polyline
            fill="none"
            points={points.map((point) => `${point.x},${point.y}`).join(' ')}
            stroke="#d1ff65"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="3"
          />
          {points.map((point) => (
            <g key={point.year}>
              <circle
                cx={point.x}
                cy={point.y}
                fill="#d1ff65"
                r="4"
                stroke="#090d0b"
                strokeWidth="2"
              />
              <text
                fill="#f3f6f3"
                fontSize="11"
                textAnchor="middle"
                x={point.x}
                y={point.y - 10}
              >
                {point.goals}
              </text>
              <text
                fill="#93a199"
                fontSize="11"
                textAnchor="middle"
                x={point.x}
                y="211"
              >
                {point.year}
              </text>
            </g>
          ))}
        </svg>
        <ul
          aria-label="Goals per season chart data"
          className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-[11px] text-muted"
        >
          {visibleSeasons.map((season) => (
            <li key={season.year}>
              {season.year}: {season.goals} {season.goals === 1 ? 'goal' : 'goals'}
            </li>
          ))}
        </ul>
      </figure>
    </SurfaceCard>
  )
}
