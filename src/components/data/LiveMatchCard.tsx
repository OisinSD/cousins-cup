import { Link } from 'react-router'
import type { Match, PlayerProfile } from '../../types/domain'
import { formatMatchStage } from '../../utils/competitionFormat'
import { TeamCrest } from './TeamCrest'

interface LiveMatchCardProps {
  match: Match
  playersById: ReadonlyMap<string, PlayerProfile>
  teamNamesById: ReadonlyMap<string, string>
  teamBadgePathsById?: ReadonlyMap<string, string>
  to: string
}

export function LiveMatchCard({
  match,
  playersById,
  teamNamesById,
  teamBadgePathsById,
  to,
}: LiveMatchCardProps) {
  const homePlayer = playersById.get(match.homePlayerId)
  const awayPlayer = playersById.get(match.awayPlayerId)
  const homeTeam = match.homeTeamId ? teamNamesById.get(match.homeTeamId) : null
  const awayTeam = match.awayTeamId ? teamNamesById.get(match.awayTeamId) : null

  return (
    <Link
      aria-label={`View live match: ${homePlayer?.displayName ?? 'Player'} versus ${awayPlayer?.displayName ?? 'Player'}`}
      className="live-card group relative block overflow-hidden rounded-2xl border border-live/45 p-5 outline-none transition hover:-translate-y-0.5 hover:border-live/70 focus-visible:ring-2 focus-visible:ring-live focus-visible:ring-offset-2 focus-visible:ring-offset-canvas motion-reduce:transform-none"
      to={to}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="flex items-center gap-2 text-[11px] font-black tracking-[0.18em] text-white">
          <span aria-hidden="true" className="live-pulse size-2.5 rounded-full bg-live motion-reduce:animate-none" />
          LIVE NOW
        </span>
        <span className="text-[10px] font-bold tracking-[0.12em] text-white/55">
          {formatMatchStage(match.stage)}
        </span>
      </div>

      <div className="mt-5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 sm:gap-5">
        <LivePlayer
          badgePath={match.homeTeamId ? teamBadgePathsById?.get(match.homeTeamId) : undefined}
          name={homePlayer?.displayName ?? 'Player unavailable'}
          teamName={homeTeam ?? 'Team not recorded'}
        />
        <div className="text-center">
          <p className="min-w-24 text-3xl font-black tracking-tight tabular-nums text-white sm:text-4xl">
            {match.score ? `${match.score.home} - ${match.score.away}` : '0 - 0'}
          </p>
          <p className="mt-1 text-[9px] font-bold tracking-[0.16em] text-live">MATCH LIVE</p>
        </div>
        <LivePlayer
          align="right"
          badgePath={match.awayTeamId ? teamBadgePathsById?.get(match.awayTeamId) : undefined}
          name={awayPlayer?.displayName ?? 'Player unavailable'}
          teamName={awayTeam ?? 'Team not recorded'}
        />
      </div>
    </Link>
  )
}

function LivePlayer({
  badgePath,
  name,
  teamName,
  align = 'left',
}: {
  badgePath?: string | undefined
  name: string
  teamName: string
  align?: 'left' | 'right'
}) {
  return (
    <div className={`flex min-w-0 items-center gap-2.5 ${align === 'right' ? 'flex-row-reverse text-right' : ''}`}>
      <TeamCrest name={teamName} path={badgePath} size="md" />
      <div className="min-w-0">
        <p className="truncate text-sm font-bold text-white sm:text-base">{name}</p>
        <p className="mt-1 truncate text-[10px] text-white/55 sm:text-xs">{teamName}</p>
      </div>
    </div>
  )
}
