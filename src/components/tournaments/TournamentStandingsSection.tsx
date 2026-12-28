import { ChevronDown, Trophy } from 'lucide-react'
import { MatchRow } from '../data/MatchRow'
import { TeamCrest } from '../data/TeamCrest'
import { EmptyState } from '../ui/EmptyState'
import { SurfaceCard } from '../ui/SurfaceCard'
import type {
  Match,
  TournamentArchive,
  TournamentGroup,
  TournamentParticipant,
} from '../../types/domain'
import { formatShortDateTime } from '../../utils/competitionFormat'

interface TournamentStandingsSectionProps {
  archive: TournamentArchive
  currentPlayerId: string
  className?: string
}

export function TournamentStandingsSection({
  archive,
  currentPlayerId,
  className = 'mt-8',
}: TournamentStandingsSectionProps) {
  const groups = archive.groups.slice().sort((first, second) =>
    first.name.localeCompare(second.name, undefined, { numeric: true }),
  )
  const isGroupFormat =
    archive.tournament.format === 'group-stage'
    || archive.tournament.format === 'round-robin'

  if (!isGroupFormat) return null

  return (
    <section
      aria-labelledby="group-standings-heading"
      className={className}
    >
      <div className="mb-4">
        <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
          GROUP STAGE
        </p>
        <h2
          className="mt-1 text-base font-semibold text-white"
          id="group-standings-heading"
        >
          Group standings
        </h2>
        <p className="mt-1 text-xs leading-5 text-muted">
          Tables are calculated from completed group results. Wins earn 3 points,
          draws 1, and losses 0; ties are broken by goal difference, then goals
          scored.
        </p>
      </div>

      {groups.length > 0 ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {groups.map((group) => (
            <GroupDetails
              archive={archive}
              currentPlayerId={currentPlayerId}
              group={group}
              key={group.id}
            />
          ))}
        </div>
      ) : (
        <SurfaceCard>
          <EmptyState
            description="Confirm the tournament groups to see standings calculated from match results."
            icon={Trophy}
            title="Groups are not set up"
          />
        </SurfaceCard>
      )}
    </section>
  )
}

function GroupDetails({
  archive,
  currentPlayerId,
  group,
}: {
  archive: TournamentArchive
  currentPlayerId: string
  group: TournamentGroup
}) {
  const standings = archive.standings
    .filter((standing) => standing.groupId === group.id)
    .slice()
    .sort((first, second) =>
      (first.position ?? Number.MAX_SAFE_INTEGER)
      - (second.position ?? Number.MAX_SAFE_INTEGER),
    )
  const groupMatches = archive.matches
    .filter((match) => match.stage === 'group' && match.groupId === group.id)
    .slice()
    .sort(compareGroupMatches)
  const completedMatchCount = groupMatches.filter(
    (match) => match.status === 'completed' && match.score !== null,
  ).length
  const qualifyingPlaces = archive.tournament.qualifyingPlayersPerGroup ?? 0
  const participantsById = new Map(
    archive.participants.map((participant) => [participant.playerId, participant]),
  )
  const matchesByRound = new Map<number, Match[]>()
  for (const match of groupMatches) {
    const roundNumber = match.roundNumber ?? 0
    matchesByRound.set(roundNumber, [
      ...(matchesByRound.get(roundNumber) ?? []),
      match,
    ])
  }

  return (
    <section aria-label={`${group.name} standings and fixtures`} className="min-w-0 space-y-3">
      <SurfaceCard className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            <p className="text-[9px] font-bold tracking-[0.16em] text-accent">
              GROUP
            </p>
            <h3 className="mt-1 text-base font-semibold text-white">{group.name}</h3>
          </div>
          <p className="text-[11px] text-muted">
            {completedMatchCount} of {groupMatches.length} matches completed
          </p>
        </div>
        {standings.length > 0 ? (
          <div
            aria-label={`Scrollable ${group.name} standings table`}
            className="min-w-0 overflow-x-auto overscroll-x-contain touch-pan-x"
            role="region"
            tabIndex={0}
          >
            <table
              aria-label={`${group.name} standings`}
              className="min-w-[560px] w-full table-auto text-left text-[10px] md:min-w-[730px] md:text-xs"
            >
              <thead className="bg-white/[0.02] text-[10px] font-semibold tracking-wide text-muted">
                <tr>
                  <th className="w-8 px-1 py-2 md:w-auto md:px-3 md:py-3">
                    <span className="md:hidden">#</span>
                    <span className="hidden md:inline">Pos</span>
                  </th>
                  <th className="min-w-[120px] px-1.5 py-2 md:min-w-0 md:px-3 md:py-3">
                    Player
                  </th>
                  <th className="hidden px-3 py-3 md:table-cell">Team</th>
                  <th className="w-8 px-0.5 py-2 text-center md:w-auto md:px-2 md:py-3">P</th>
                  <th className="px-0.5 py-2 text-center md:px-2 md:py-3">W</th>
                  <th className="px-0.5 py-2 text-center md:px-2 md:py-3">D</th>
                  <th className="px-0.5 py-2 text-center md:px-2 md:py-3">L</th>
                  <th className="px-0.5 py-2 text-center md:px-2 md:py-3">GF</th>
                  <th className="px-0.5 py-2 text-center md:px-2 md:py-3">GA</th>
                  <th className="w-10 px-0.5 py-2 text-center md:w-auto md:px-2 md:py-3">GD</th>
                  <th className="w-11 px-0.5 py-2 text-center md:w-auto md:px-3 md:py-3 md:text-right">PTS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {standings.map((standing) => {
                  const participant = participantsById.get(standing.playerId)
                  const player = archive.playersById.get(standing.playerId)
                  const teamName = getSelectedTeamName(
                    participant,
                    archive.teamNamesById,
                  )
                  const teamBadgePath =
                  !participant?.selectedTeamName && participant?.selectedTeamId
                    ? archive.teamBadgePathsById.get(participant.selectedTeamId)
                    : undefined
                  const qualifies =
                    qualifyingPlaces > 0
                    && standing.position !== null
                    && standing.position <= qualifyingPlaces
                  const isCurrentPlayer =
                    standing.playerId === currentPlayerId

                  return (
                    <tr
                      className={qualifies
                        ? 'bg-success/[0.08]'
                        : isCurrentPlayer
                          ? 'bg-accent/[0.08]'
                          : undefined}
                      key={standing.playerId}
                    >
                      <td className={`border-l-2 px-1 py-2 font-semibold tabular-nums md:px-3 md:py-3 ${
                        qualifies ? 'border-success text-success' : 'border-transparent text-muted'
                      }`}>
                        <span className="inline-flex min-w-5 justify-center">
                          {standing.position ?? '—'}
                        </span>
                      </td>
                      <td className="max-w-52 min-w-[120px] px-1.5 py-2 md:min-w-0 md:px-3 md:py-3">
                        <span className="block truncate font-medium text-white">
                          {player?.displayName ?? 'Player details unavailable'}
                        </span>
                        {isCurrentPlayer && (
                          <span className="mt-1 inline-block rounded-full bg-accent/10 px-1.5 py-0.5 text-[9px] font-semibold text-accent md:ml-2 md:mt-0 md:px-2">
                            You
                          </span>
                        )}
                        {qualifies && (
                          <span
                            className="ml-1 mt-1 inline-block rounded-full border border-success/30 px-1.5 py-0.5 text-[9px] font-semibold text-success md:ml-2 md:mt-0 md:px-2"
                          >
                            <span aria-hidden="true" className="md:hidden">Q</span>
                            <span className="sr-only md:not-sr-only md:inline">Qualifies</span>
                          </span>
                        )}
                        <span className="mt-0.5 block truncate text-[10px] text-muted md:hidden">
                          {teamName}
                        </span>
                      </td>
                      <td className="hidden max-w-48 px-3 py-3 md:table-cell">
                        <span className="flex min-w-0 items-center gap-2 text-muted">
                          {teamName !== 'Not selected' && (
                            <TeamCrest name={teamName} path={teamBadgePath} />
                          )}
                          <span className="truncate">{teamName}</span>
                        </span>
                      </td>
                      <StatCell value={standing.played} />
                      <StatCell value={standing.wins} />
                      <StatCell value={standing.draws} />
                      <StatCell value={standing.losses} />
                      <StatCell value={standing.goalsFor} />
                      <StatCell value={standing.goalsAgainst} />
                      <StatCell
                        className="px-0.5 md:px-2"
                        value={
                          standing.goalDifference > 0
                            ? `+${standing.goalDifference}`
                            : standing.goalDifference
                        }
                      />
                      <td className="px-0.5 py-2 text-center font-bold tabular-nums text-accent md:px-3 md:py-3 md:text-right">
                        {standing.points}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4 text-xs text-muted">
            No group members are available for this table.
          </div>
        )}
        {qualifyingPlaces > 0 && (
          <p className="border-t border-line px-4 py-3 text-[10px] text-muted">
            Positions 1–{qualifyingPlaces} qualify from this group.
          </p>
        )}
      </SurfaceCard>

      <details className="group rounded-xl border border-line bg-panel">
        <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
          <span className="text-xs font-semibold text-white">
            {group.name} fixtures
            <span className="ml-2 font-normal text-muted">
              {groupMatches.length} {groupMatches.length === 1 ? 'match' : 'matches'}
            </span>
          </span>
          <ChevronDown
            aria-hidden="true"
            className="shrink-0 text-muted transition-transform group-open:rotate-180"
            size={15}
          />
        </summary>
        {matchesByRound.size > 0 ? (
          <div className="space-y-4 border-t border-line p-3">
            {[...matchesByRound.entries()]
              .sort(([first], [second]) => first - second)
              .map(([roundNumber, matches]) => (
                <div key={roundNumber}>
                  <h4 className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-wide text-muted">
                    {roundNumber > 0 ? `Round ${roundNumber}` : 'Fixtures'}
                  </h4>
                  <div className="space-y-2">
                    {matches.map((match) => (
                      <details className="group/match" key={match.id}>
                        <summary className="cursor-pointer list-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
                          <MatchRow
                            highlightPlayerId={currentPlayerId}
                            match={match}
                            participantsByPlayerId={participantsById}
                            playersById={archive.playersById}
                            teamBadgePathsById={archive.teamBadgePathsById}
                            teamNamesById={archive.teamNamesById}
                            variant="scoreboard"
                          />
                        </summary>
                        <div className="mt-1 rounded-xl border border-line bg-ink-950/30 px-3 py-2 text-[10px] text-muted">
                          {match.scheduledAt
                            ? `Scheduled ${formatShortDateTime(match.scheduledAt)}`
                            : 'No date or time recorded'}
                          {match.penaltyScore
                            ? ` · Penalties ${match.penaltyScore.home}–${match.penaltyScore.away}`
                            : ''}
                        </div>
                      </details>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        ) : (
          <p className="border-t border-line p-4 text-xs leading-5 text-muted">
            Fixtures for this group have not been generated yet.
          </p>
        )}
      </details>
    </section>
  )
}

function StatCell({
  className = '',
  value,
}: {
  className?: string
  value: number | string
}) {
  return (
    <td className={`px-0.5 py-2 text-center tabular-nums text-muted md:px-2 md:py-3 ${className}`}>
      {value}
    </td>
  )
}

function getSelectedTeamName(
  participant: TournamentParticipant | undefined,
  teamNamesById: ReadonlyMap<string, string>,
): string {
  if (!participant) return 'Not selected'
  if (participant.selectedTeamName) return participant.selectedTeamName
  if (!participant.selectedTeamId) return 'Not selected'

  return teamNamesById.get(participant.selectedTeamId) ?? 'Team unavailable'
}

function compareGroupMatches(first: Match, second: Match): number {
  const roundDifference =
    (first.roundNumber ?? Number.MAX_SAFE_INTEGER)
    - (second.roundNumber ?? Number.MAX_SAFE_INTEGER)
  if (roundDifference !== 0) return roundDifference
  const dateDifference =
    (first.scheduledAt?.getTime() ?? first.updatedAt?.getTime() ?? 0)
    - (second.scheduledAt?.getTime() ?? second.updatedAt?.getTime() ?? 0)
  return dateDifference || first.id.localeCompare(second.id)
}
