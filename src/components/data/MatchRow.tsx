import { CalendarDays } from 'lucide-react'
import { Link } from 'react-router'
import type {
  Match,
  PlayerProfile,
  TournamentParticipant,
} from '../../types/domain'
import { formatMatchStage, formatMatchStatus, formatShortDateTime } from '../../utils/competitionFormat'
import { Badge } from '../ui/Badge'
import { SurfaceCard } from '../ui/SurfaceCard'
import { TeamCrest } from './TeamCrest'

interface MatchRowProps {
  match: Match
  playersById: ReadonlyMap<string, PlayerProfile>
  teamNamesById: ReadonlyMap<string, string>
  participantsByPlayerId?: ReadonlyMap<string, TournamentParticipant>
  teamBadgePathsById?: ReadonlyMap<string, string>
  highlightPlayerId?: string
  winnerPlayerId?: string | null
  variant?: 'default' | 'scoreboard'
  to?: string
}

function getTeamName(
  playerId: string,
  teamId: string | null,
  participantsByPlayerId: ReadonlyMap<string, TournamentParticipant> | undefined,
  teamNamesById: ReadonlyMap<string, string>,
) {
  const selectedTeamName = participantsByPlayerId?.get(playerId)?.selectedTeamName

  if (selectedTeamName) return selectedTeamName
  if (!teamId) return 'Team not recorded'

  return teamNamesById.get(teamId) ?? 'Team details unavailable'
}

export function MatchRow({
  match,
  playersById,
  teamNamesById,
  participantsByPlayerId,
  teamBadgePathsById,
  highlightPlayerId,
  winnerPlayerId,
  variant = 'default',
  to,
}: MatchRowProps) {
  const homePlayer = playersById.get(match.homePlayerId)
  const awayPlayer = playersById.get(match.awayPlayerId)

  const homeParticipant = participantsByPlayerId?.get(match.homePlayerId)
  const awayParticipant = participantsByPlayerId?.get(match.awayPlayerId)

  const homeTeamName = getTeamName(
    match.homePlayerId,
    match.homeTeamId,
    participantsByPlayerId,
    teamNamesById,
  )
  const awayTeamName = getTeamName(
    match.awayPlayerId,
    match.awayTeamId,
    participantsByPlayerId,
    teamNamesById,
  )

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

  const statusTone =
    match.status === 'completed'
      ? 'accent'
      : match.status === 'in-progress'
        ? 'info'
        : match.status === 'postponed'
          ? 'warning'
          : 'neutral'

  if (variant === 'scoreboard') {
    const scoreboard = (
      <article
        className={`rounded-2xl border bg-panel p-2.5 transition sm:p-4 ${
          match.status === 'in-progress'
            ? 'live-card border-live/40 shadow-[inset_3px_0_0_0_rgba(239,62,69,0.85)]'
            : match.status === 'completed'
              ? 'border-accent/20'
              : 'border-line'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge>{formatMatchStage(match.stage)}</Badge>
            <Badge tone={statusTone}>
              {match.status === 'in-progress' && (
                <span
                  aria-hidden="true"
                  className="mr-1.5 inline-block size-1.5 animate-pulse rounded-full bg-current"
                />
              )}
              {formatMatchStatus(match.status)}
            </Badge>
          </div>
          {match.scheduledAt && (
            <span className="flex items-center gap-1.5 text-[10px] text-muted">
              <CalendarDays aria-hidden="true" size={12} />
              {formatShortDateTime(match.scheduledAt)}
            </span>
          )}
        </div>

        <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 sm:gap-3">
          <ScoreboardPlayer
            badgePath={homeBadgePath}
            highlight={highlightPlayerId === match.homePlayerId}
            name={homePlayer?.displayName ?? 'Player details unavailable'}
            teamName={homeTeamName}
            winner={winnerPlayerId === match.homePlayerId}
          />
          <div className="min-w-[3.25rem] text-center">
            <p className={`whitespace-nowrap text-lg font-bold tabular-nums sm:text-2xl ${
              match.score && match.status !== 'scheduled' && match.status !== 'postponed'
                ? 'text-white'
                : 'text-muted'
            }`}>
              {match.score
                && (match.status === 'completed' || match.status === 'in-progress')
                ? `${match.score.home} – ${match.score.away}`
                : 'vs'}
            </p>
            {match.penaltyScore && (
              <p className="mt-0.5 text-[9px] tabular-nums text-muted">
                Pens {match.penaltyScore.home}–{match.penaltyScore.away}
              </p>
            )}
          </div>
          <ScoreboardPlayer
            align="right"
            badgePath={awayBadgePath}
            highlight={highlightPlayerId === match.awayPlayerId}
            name={awayPlayer?.displayName ?? 'Player details unavailable'}
            teamName={awayTeamName}
            winner={winnerPlayerId === match.awayPlayerId}
          />
        </div>
      </article>
    )

    if (!to) return scoreboard
    return (
      <Link
        aria-label={`Open tournament page for the match between ${homePlayer?.displayName ?? 'Player'} and ${awayPlayer?.displayName ?? 'Player'}`}
        className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
        to={to}
      >
        {scoreboard}
      </Link>
    )
  }

  const content = (
    <SurfaceCard className="p-3 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <Badge>{formatMatchStage(match.stage)}</Badge>
          <Badge tone={statusTone}>
            {formatMatchStatus(match.status)}
          </Badge>
        </div>
        {match.scheduledAt && (
          <span className="flex items-center gap-1.5 text-[11px] text-muted">
            <CalendarDays aria-hidden="true" size={13} />
            {formatShortDateTime(match.scheduledAt)}
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 sm:gap-3">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-semibold text-white sm:text-sm">
            {homePlayer?.displayName ?? 'Player details unavailable'}
            {highlightPlayerId === match.homePlayerId && (
              <span className="ml-1 text-[9px] font-medium text-accent sm:ml-1.5 sm:text-[10px]">You</span>
            )}
          </p>
          <p className="mt-0.5 truncate text-[9px] text-muted sm:mt-1 sm:text-[11px]">
            {homeTeamName}
          </p>
        </div>
        <p className="min-w-[3.25rem] whitespace-nowrap text-center text-sm font-semibold tabular-nums text-white sm:text-lg">
          {match.score && (match.status === 'completed' || match.status === 'in-progress')
            ? `${match.score.home} – ${match.score.away}`
            : 'vs'}
        </p>
        <div className="min-w-0 text-right">
          <p className="truncate text-[11px] font-semibold text-white sm:text-sm">
            {awayPlayer?.displayName ?? 'Player details unavailable'}
            {highlightPlayerId === match.awayPlayerId && (
              <span className="ml-1 text-[9px] font-medium text-accent sm:ml-1.5 sm:text-[10px]">You</span>
            )}
          </p>
          <p className="mt-0.5 truncate text-[9px] text-muted sm:mt-1 sm:text-[11px]">
            {awayTeamName}
          </p>
        </div>
      </div>
    </SurfaceCard>
  )

  if (!to) return content

  return (
    <Link
      aria-label={`Open tournament page for the match between ${homePlayer?.displayName ?? 'Player'} and ${awayPlayer?.displayName ?? 'Player'}`}
      className="block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-canvas"
      to={to}
    >
      {content}
    </Link>
  )
}

function ScoreboardPlayer({
  badgePath,
  highlight,
  name,
  teamName,
  winner,
  align = 'left',
}: {
  badgePath?: string | undefined
  highlight: boolean
  name: string
  teamName: string
  winner: boolean
  align?: 'left' | 'right'
}) {
  return (
    <div className={`flex min-w-0 items-center gap-1 sm:gap-2 ${
      align === 'right' ? 'flex-row-reverse text-right' : ''
    }`}>
      <TeamCrest name={teamName} path={badgePath} />
      <div className="min-w-0">
        <p className={`truncate text-[11px] font-semibold sm:text-sm ${
          winner ? 'text-accent' : 'text-white'
        }`}>
          {name}
          {highlight && (
            <span className="ml-1 text-[9px] font-medium text-accent sm:ml-1.5">You</span>
          )}
        </p>
        <p className="mt-0.5 truncate text-[9px] text-muted sm:text-[10px]">
          {teamName}
        </p>
      </div>
    </div>
  )
}