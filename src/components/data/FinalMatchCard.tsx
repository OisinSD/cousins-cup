import type { Match, PlayerProfile } from '../../types/domain'
import worldCupImage from '../../assets/worldCup.pgn.png'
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
      compact ? 'p-3 sm:p-4' : 'p-3 sm:p-5 md:p-7'
    }`}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-0 flex w-[42%] items-center justify-end"
      >
        <img
          alt=""
          className="max-h-full max-w-full object-contain object-right opacity-[0.16] mix-blend-screen"
          decoding="async"
          src={worldCupImage}
        />
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#121a15] via-[#121a15]/90 to-transparent"
      />
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-2">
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

      <div className="relative z-10 mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 sm:mt-5 sm:gap-6">
        <FinalPlayer
          badgePath={match.homeTeamId ? teamBadgePathsById.get(match.homeTeamId) : undefined}
          name={homePlayer?.displayName ?? 'To be determined'}
          teamName={homeTeam ?? 'Team pending'}
        />
        <div className="min-w-[3.25rem] text-center">
          <p className={`${compact ? 'text-lg sm:text-2xl' : 'text-2xl sm:text-4xl'} whitespace-nowrap font-black tabular-nums text-white`}>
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
    <div className={`flex min-w-0 items-center gap-1 ${
      align === 'right' ? 'flex-row-reverse text-right' : ''
    }`}>
      <TeamCrest name={teamName} path={badgePath} size="md" />
      <div className="min-w-0">
        <p className="truncate text-[11px] font-bold text-white sm:text-lg">{name}</p>
        <p className="mt-0.5 truncate text-[9px] text-gold/70 sm:mt-1 sm:text-xs">{teamName}</p>
      </div>
    </div>
  )
}
