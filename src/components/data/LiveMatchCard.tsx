import { Link } from 'react-router'
import type {
  Match,
  PlayerProfile,
  TournamentParticipant,
} from '../../types/domain'
import { formatMatchStage } from '../../utils/competitionFormat'
import { TeamCrest } from './TeamCrest'

interface LiveMatchCardProps {
  match: Match
  playersById: ReadonlyMap<string, PlayerProfile>
  participantsByPlayerId?: ReadonlyMap<string, TournamentParticipant>
  teamNamesById: ReadonlyMap<string, string>
  teamBadgePathsById?: ReadonlyMap<string, string>
  to: string
}

export function LiveMatchCard({
  match,
  playersById,
  participantsByPlayerId,
  teamNamesById,
  teamBadgePathsById,
  to,
}: LiveMatchCardProps) {
  const homePlayer = playersById.get(match.homePlayerId)
  const awayPlayer = playersById.get(match.awayPlayerId)

  const homeParticipant = participantsByPlayerId?.get(match.homePlayerId)
  const awayParticipant = participantsByPlayerId?.get(match.awayPlayerId)

  const homeTeam =
    homeParticipant?.selectedTeamName ||
    (match.homeTeamId ? teamNamesById.get(match.homeTeamId) : null)

  const awayTeam =
    awayParticipant?.selectedTeamName ||
    (match.awayTeamId ? teamNamesById.get(match.awayTeamId) : null)

  const homeBadgePath = homeParticipant?.selectedTeamName
    ? undefined
    : match.homeTeamId
      ? teamBadgePathsById?.get(match.homeTeamId)
      : undefined

  const awayBadgePath = awayParticipant?.selectedTeamName
    ? undefined
    : match.awayTeamId
      ? teamBadgePathsById?.get(match.awayTeamId)
      : undefined

  return (
    <Link
      aria-label={`View live match: ${homePlayer?.displayName ?? 'Player'} versus ${awayPlayer?.displayName ?? 'Player'}`}
      className="live-card group relative block overflow-hidden rounded-2xl border border-live/45 p-3 outline-none transition hover:-translate-y-0.5 hover:border-live/70 focus-visible:ring-2 focus-visible:ring-live focus-visible:ring-offset-2 focus-visible:ring-offset-canvas motion-reduce:transform-none sm:p-5"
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

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 sm:mt-5 sm:gap-5">
        <LivePlayer
          badgePath={homeBadgePath}
          name={homePlayer?.displayName ?? 'Player unavailable'}
          teamName={homeTeam ?? 'Team not recorded'}
        />
        <div className="min-w-[3.25rem] text-center">
          <p className="whitespace-nowrap text-2xl font-black tracking-tight tabular-nums text-white sm:text-4xl">
            {match.score ? `${match.score.home} - ${match.score.away}` : '0 - 0'}
          </p>
          <p className="mt-1 text-[8px] font-bold tracking-[0.12em] text-live sm:text-[9px] sm:tracking-[0.16em]">MATCH LIVE</p>
        </div>
        <LivePlayer
          badgePath={awayBadgePath}
          name={awayPlayer?.displayName ?? 'Player unavailable'}
          align="right"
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
    <div className={`flex min-w-0 items-center gap-1 ${
      align === 'right' ? 'flex-row-reverse text-right' : ''
    }`}>
      <TeamCrest name={teamName} path={badgePath} size="md" />
      <div className="min-w-0">
        <p className="truncate text-[11px] font-bold text-white sm:text-base">{name}</p>
        <p className="mt-0.5 truncate text-[9px] text-white/55 sm:mt-1 sm:text-xs">{teamName}</p>
      </div>
    </div>
  )
}