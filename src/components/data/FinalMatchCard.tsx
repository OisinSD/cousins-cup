import { Trophy } from 'lucide-react'
import type { Match, PlayerProfile } from '../../types/domain'
import { TeamCrest } from './TeamCrest'

interface FinalMatchCardProps {
  match: Match
  playersById: ReadonlyMap<string, PlayerProfile>
  teamNamesById: ReadonlyMap<string, string>
  teamBadgePathsById: ReadonlyMap<string, string>
  compact?: boolean
}

export function FinalMatchCard({
  match,
  playersById,
  teamNamesById,
  teamBadgePathsById,
  compact = false,
}: FinalMatchCardProps) {
  const homePlayer = playersById.get(match.homePlayerId)
  const awayPlayer = playersById.get(match.awayPlayerId)
  const homeTeam = match.homeTeamId ? teamNamesById.get(match.homeTeamId) : null
  const awayTeam = match.awayTeamId ? teamNamesById.get(match.awayTeamId) : null
  const isLive = match.status === 'in-progress'
  const isCompleted = match.status === 'completed'

  return (
    <article className={`champion-glow relative overflow-hidden border border-gold/45 ${
      compact ? 'p-4' : 'p-5 sm:p-7'
    }`}>
      <Trophy
        aria-hidden="true"
        className="pointer-events-none absolute right-5 top-4 text-gold/[0.08]"
        size={compact ? 72 : 130}
        strokeWidth={1}
      />
      <div className="relative flex flex-wrap items-center justify-between gap-2">
        <p className="text-[11px] font-black tracking-[0.24em] text-gold">FINAL</p>
        {isLive ? (
          <span className="flex items-center gap-2 border border-live/40 bg-live/10 px-2.5 py-1 text-[10px] font-bold text-white">
            <span aria-hidden="true" className="live-pulse size-2 rounded-full bg-live motion-reduce:animate-none" />
            LIVE
          </span>
        ) : isCompleted ? (
          <span className="border border-gold/30 bg-gold/10 px-2.5 py-1 text-[10px] font-bold text-gold">
            FINAL RESULT
          </span>
        ) : (
          <span className="border border-white/10 px-2.5 py-1 text-[10px] font-bold text-white/60">
            UPCOMING
          </span>
        )}
      </div>

      <div className={`mt-5 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 ${compact ? '' : 'sm:mt-7 sm:gap-6'}`}>
        <FinalPlayer
          badgePath={match.homeTeamId ? teamBadgePathsById.get(match.homeTeamId) : undefined}
          name={homePlayer?.displayName ?? 'To be determined'}
          teamName={homeTeam ?? 'Team pending'}
        />
        <div className="text-center">
          <p className={`${compact ? 'text-2xl' : 'text-4xl sm:text-5xl'} min-w-24 font-black tabular-nums text-white`}>
            {match.score && (isCompleted || isLive)
              ? `${match.score.home} - ${match.score.away}`
              : 'VS'}
          </p>
          {match.penaltyScore && (
            <p className="mt-1 text-[9px] text-gold">
              PEN {match.penaltyScore.home}-{match.penaltyScore.away}
            </p>
          )}
        </div>
        <FinalPlayer
          align="right"
          badgePath={match.awayTeamId ? teamBadgePathsById.get(match.awayTeamId) : undefined}
          name={awayPlayer?.displayName ?? 'To be determined'}
          teamName={awayTeam ?? 'Team pending'}
        />
      </div>
    </article>
  )
}

function FinalPlayer({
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
        <p className="truncate text-sm font-bold text-white sm:text-lg">{name}</p>
        <p className="mt-1 truncate text-[10px] text-gold/70 sm:text-xs">{teamName}</p>
      </div>
    </div>
  )
}
