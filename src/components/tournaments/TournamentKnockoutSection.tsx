import { Trophy } from 'lucide-react'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { FormFeedback } from '../auth/FormFeedback'
import { Badge } from '../ui/Badge'
import { SurfaceCard } from '../ui/SurfaceCard'
import { TeamCrest } from '../data/TeamCrest'
import {
  generateTournamentKnockout,
  resolveTournamentQualificationTies,
} from '../../services/matchManagementService'
import type {
  KnockoutBracket,
  KnockoutBracketMatch,
  KnockoutEntrantSlot,
  QualificationCutoffTie,
  TournamentArchive,
} from '../../types/domain'
import { getAuthErrorMessage } from '../../utils/authErrors'
import {
  formatMatchStage,
  formatMatchStatus,
  formatShortDateTime,
} from '../../utils/competitionFormat'

interface TournamentKnockoutSectionProps {
  archive: TournamentArchive
  canManage: boolean
  onRefresh: () => void
}

export function TournamentKnockoutSection({
  archive,
  canManage,
  onRefresh,
}: TournamentKnockoutSectionProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [selectedByGroup, setSelectedByGroup] = useState<
    Record<string, string[]>
  >({})
  const bracket = archive.knockoutBracket
  const unresolvedTies = useMemo(
    () =>
      bracket?.cutoffTies.filter(
        (tie) => tie.playoffMatchId === null && tie.selectedPlayerIds === null,
      ) ?? [],
    [bracket],
  )

  if (archive.tournament.format !== 'group-stage') return null

  const groupMatches = archive.matches.filter((match) => match.stage === 'group')
  const canStart =
    archive.tournament.fixtureGenerationComplete === true
    && typeof archive.tournament.fixtureCount === 'number'
    && groupMatches.length === archive.tournament.fixtureCount
    && groupMatches.length > 0
    && groupMatches.every((match) => match.status === 'completed' && match.score)

  async function handleStart() {
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await generateTournamentKnockout(archive.tournament.id)
      setSuccess('Qualification is ready. The bracket has been generated.')
      onRefresh()
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function handleResolveTies(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await resolveTournamentQualificationTies({
        tournamentId: archive.tournament.id,
        selectedPlayerIdsByGroup: selectedByGroup,
      })
      setSelectedByGroup({})
      setSuccess('Qualification choices saved.')
      onRefresh()
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby="knockout-heading" className="mt-8">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3 sm:mb-4">
        <div>
          <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
            QUALIFICATION AND BRACKET
          </p>
          <h2 className="mt-1 text-base font-semibold text-white" id="knockout-heading">
            Knockout progression
          </h2>
        </div>
        {bracket && (
          <Badge tone={bracket.status === 'completed' ? 'neutral' : 'accent'}>
            {formatBracketStatus(bracket.status)}
          </Badge>
        )}
      </div>

      <SurfaceCard className="p-3 sm:p-6">
        {!bracket ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
                <Trophy aria-hidden="true" size={17} />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Group stage qualification
                </h3>
                <p className="mt-1 max-w-2xl text-xs leading-5 text-muted">
                  Once every group fixture is complete, qualifying places are
                  calculated from the saved standings. Tied two-player cutoffs
                  receive a playoff; larger ties need an admin selection.
                </p>
              </div>
            </div>
            {canManage && (
              <button
                className="min-h-10 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
                disabled={!canStart || busy}
                onClick={() => void handleStart()}
                type="button"
              >
                {busy ? 'Preparing…' : 'Generate knockout stage'}
              </button>
            )}
          </div>
        ) : (
          <BracketProgress
            archive={archive}
            bracket={bracket}
            canManage={canManage}
            busy={busy}
            onResolveTies={handleResolveTies}
            onTogglePlayer={(groupId, playerId) => {
              setSelectedByGroup((current) => {
                const selected = current[groupId] ?? []
                return {
                  ...current,
                  [groupId]: selected.includes(playerId)
                    ? selected.filter((item) => item !== playerId)
                    : [...selected, playerId],
                }
              })
            }}
            selectedByGroup={selectedByGroup}
            unresolvedTies={unresolvedTies}
          />
        )}
        <div className="mt-4 space-y-3">
          <FormFeedback kind="error" message={error} />
          <FormFeedback kind="success" message={success} />
        </div>
      </SurfaceCard>
    </section>
  )
}

function BracketProgress({
  archive,
  bracket,
  canManage,
  busy,
  onResolveTies,
  onTogglePlayer,
  selectedByGroup,
  unresolvedTies,
}: {
  archive: TournamentArchive
  bracket: KnockoutBracket
  canManage: boolean
  busy: boolean
  onResolveTies: (event: FormEvent<HTMLFormElement>) => void
  onTogglePlayer: (groupId: string, playerId: string) => void
  selectedByGroup: Record<string, string[]>
  unresolvedTies: readonly QualificationCutoffTie[]
}) {
  const playerName = (playerId: string | null) =>
    playerId
      ? archive.playersById.get(playerId)?.displayName ?? 'Player details unavailable'
      : 'To be determined'
  const matchById = new Map(archive.matches.map((match) => [match.id, match]))
  const hasSelectionErrors = unresolvedTies.some(
    (tie) => (selectedByGroup[tie.groupId]?.length ?? 0) !== tie.requiredAdvancers,
  )

  return (
    <div className="space-y-3 sm:space-y-5">
      {bracket.status === 'awaiting-admin-resolution' && (
        <div>
          <h3 className="text-sm font-semibold text-white">
            Admin selection required
          </h3>
          <p className="mt-1 text-xs leading-5 text-muted">
            Choose the exact number of players needed from each tied qualifying
            position. This decision is locked once the bracket starts.
          </p>
          {unresolvedTies.length > 0 && (
            <form className="mt-4 space-y-4" onSubmit={onResolveTies}>
              {unresolvedTies.map((tie) => (
                <fieldset className="rounded-xl border border-line p-4" key={tie.groupId}>
                  <legend className="px-1 text-xs font-semibold text-white">
                    {tie.groupName}: choose {tie.requiredAdvancers}
                  </legend>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    {tie.candidatePlayerIds.map((playerId) => (
                      <label
                        className="flex min-h-10 items-center gap-2 rounded-lg bg-white/[0.03] px-3 text-xs text-white"
                        key={playerId}
                      >
                        <input
                          checked={(selectedByGroup[tie.groupId] ?? []).includes(playerId)}
                          className="size-4 accent-[#d1ff65]"
                          disabled={!canManage || busy}
                          onChange={() => onTogglePlayer(tie.groupId, playerId)}
                          type="checkbox"
                        />
                        {playerName(playerId)}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ))}
              {canManage && (
                <button
                  className="min-h-10 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={busy || hasSelectionErrors}
                  type="submit"
                >
                  {busy ? 'Saving…' : 'Confirm qualifiers'}
                </button>
              )}
            </form>
          )}
        </div>
      )}

      {bracket.qualificationPlayoffs.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold text-white">Qualification playoffs</h3>
          <div className="mt-2 space-y-2">
            {bracket.qualificationPlayoffs.map((playoff) => {
              const match = matchById.get(playoff.matchId)
              const groupName =
                bracket.cutoffTies.find((tie) => tie.groupId === playoff.groupId)?.groupName
                ?? playoff.groupId
              return (
                <div
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line px-3 py-2.5"
                  key={playoff.matchId}
                >
                  <span className="text-xs text-white">
                    {playerName(playoff.homePlayerId)} <span className="text-muted">vs</span> {playerName(playoff.awayPlayerId)}
                    <span className="ml-2 text-muted">· {groupName}</span>
                  </span>
                  <span className="text-[11px] font-medium text-muted">
                    {playoff.winnerId
                      ? `Advanced: ${playerName(playoff.winnerId)}`
                      : match?.status === 'completed'
                        ? 'Awaiting result update'
                        : 'Awaiting playoff result'}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {bracket.rounds.length > 0 && (
        <KnockoutBracketColumns
          archive={archive}
          bracket={bracket}
          matchById={matchById}
        />
      )}

      {bracket.rounds.length === 0 && bracket.status !== 'awaiting-admin-resolution' && (
        <p className="rounded-xl border border-line bg-white/[0.02] p-3 text-xs leading-5 text-muted">
          The knockout bracket will be generated after all qualification playoffs
          and admin selections are resolved.
        </p>
      )}
      {!canManage && unresolvedTies.length > 0 && (
        <p className="text-xs leading-5 text-muted">
          An administrator must resolve the tied qualifying position.
        </p>
      )}
      {canManage && bracket.status === 'awaiting-admin-resolution' && unresolvedTies.length === 0 && (
        <p className="text-xs leading-5 text-muted">
          Qualification selections are saved. The remaining playoff results
          will determine the bracket.
        </p>
      )}
    </div>
  )
}

const bracketCardHeight = 112
const bracketMatchStep = 140
const bracketConnectorWidth = 34

function KnockoutBracketColumns({
  archive,
  bracket,
  matchById,
}: {
  archive: TournamentArchive
  bracket: KnockoutBracket
  matchById: ReadonlyMap<string, TournamentArchive['matches'][number]>
}) {
  const isCompact = useIsCompactLayout()
  const cardHeight = isCompact ? 84 : bracketCardHeight
  const matchStep = isCompact ? 104 : bracketMatchStep
  const connectorWidth = isCompact ? 24 : bracketConnectorWidth
  const firstRoundMatchCount = bracket.rounds[0]?.matches.length ?? 0
  const bracketHeight = Math.max(
    cardHeight,
    firstRoundMatchCount * matchStep - (matchStep - cardHeight),
  )

  return (
    <section aria-label="Knockout bracket">
      <div className="mb-3">
        <p className="text-[10px] font-bold tracking-[0.16em] text-muted">
          CHAMPIONSHIP BRACKET
        </p>
        <h3 className="mt-1 text-sm font-semibold text-white">
          Knockout rounds
        </h3>
      </div>
      <div className="min-w-0 max-w-full overflow-x-auto overscroll-x-contain touch-pan-x rounded-2xl border border-line bg-ink-950/25 p-2 sm:p-5">
        <div className={`flex min-w-max items-stretch ${
          bracket.rounds.length === 1 ? 'w-full justify-center' : ''
        }`}>
          {bracket.rounds.map((round, roundIndex) => {
            const level = 2 ** roundIndex
            const offset = (matchStep * (level - 1)) / 2
            const matchGap = matchStep * level - cardHeight
            const isFinalRound = roundIndex === bracket.rounds.length - 1

            return (
              <div className="contents" key={round.round}>
                <div className="w-64 shrink-0">
                  <h4 className={`mb-2 text-[10px] font-bold uppercase tracking-[0.14em] sm:mb-3 ${
                    isFinalRound ? 'text-accent' : 'text-muted'
                  }`}>
                    {formatMatchStage(round.stage)}
                  </h4>
                  <div
                    className="flex flex-col"
                    style={{
                      gap: `${matchGap}px`,
                      height: `${bracketHeight}px`,
                      paddingBottom: `${offset}px`,
                      paddingTop: `${offset}px`,
                    }}
                  >
                    {round.matches.map((match) => (
                      <KnockoutMatchCard
                        archive={archive}
                        isFinal={isFinalRound}
                        key={match.id}
                        match={match}
                        savedMatch={match.matchId ? matchById.get(match.matchId) : null}
                      />
                    ))}
                  </div>
                </div>
                {roundIndex < bracket.rounds.length - 1 && (
                  <BracketConnectors
                    cardHeight={cardHeight}
                    connectorWidth={connectorWidth}
                    height={bracketHeight}
                    matchStep={matchStep}
                    matchCount={round.matches.length}
                    roundIndex={roundIndex}
                  />
                )}
              </div>
            )
          })}
        </div>
      </div>
      <p className="mt-2 text-[10px] text-muted">
        Swipe horizontally to explore the bracket. Select a match for its date,
        score and result details.
      </p>
    </section>
  )
}

function BracketConnectors({
  cardHeight,
  connectorWidth,
  height,
  matchCount,
  matchStep,
  roundIndex,
}: {
  cardHeight: number
  connectorWidth: number
  height: number
  matchCount: number
  matchStep: number
  roundIndex: number
}) {
  const level = 2 ** roundIndex
  const offset = (matchStep * (level - 1)) / 2
  const targetOffset = (matchStep * (level * 2 - 1)) / 2

  return (
    <svg
      aria-hidden="true"
      className="mt-5 shrink-0 overflow-visible text-accent/30 sm:mt-[30px]"
      height={height}
      width={connectorWidth}
    >
      {Array.from({ length: matchCount }, (_, index) => {
        const fromY =
          offset + cardHeight / 2 + index * matchStep * level
        const targetY =
          targetOffset
          + cardHeight / 2
          + Math.floor(index / 2) * matchStep * level * 2
        return (
          <path
            d={`M 0 ${fromY} H ${connectorWidth / 2} V ${targetY} H ${connectorWidth}`}
            fill="none"
            key={index}
            stroke="currentColor"
            strokeWidth="1.5"
          />
        )
      })}
    </svg>
  )
}

function useIsCompactLayout() {
  const [isCompact, setIsCompact] = useState(
    () => window.matchMedia('(max-width: 639px)').matches,
  )

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 639px)')
    const updateCompactLayout = () => setIsCompact(mediaQuery.matches)
    mediaQuery.addEventListener('change', updateCompactLayout)
    updateCompactLayout()

    return () => mediaQuery.removeEventListener('change', updateCompactLayout)
  }, [])

  return isCompact
}

function KnockoutMatchCard({
  archive,
  isFinal,
  match,
  savedMatch,
}: {
  archive: TournamentArchive
  isFinal: boolean
  match: KnockoutBracketMatch
  savedMatch: TournamentArchive['matches'][number] | null | undefined
}) {
  const homeName = getEntrantName(match.home, archive)
  const awayName = getEntrantName(match.away, archive)
  const content = (
    <div
      className={`flex h-[84px] flex-col justify-center rounded-xl border p-2 sm:h-[112px] sm:p-3 ${
        isFinal
          ? 'border-accent/40 bg-accent/[0.05] shadow-[0_0_24px_rgba(209,255,101,0.06)]'
          : match.status === 'completed'
            ? 'border-accent/20 bg-panel'
            : 'border-line bg-panel'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[9px] font-semibold uppercase tracking-wide text-muted">
          {isFinal ? 'Championship final' : `Match ${match.position + 1}`}
        </span>
        <Badge
          tone={
            match.status === 'completed'
              ? 'accent'
              : savedMatch?.status === 'in-progress'
                ? 'info'
                : 'neutral'
          }
        >
          {savedMatch
            ? formatMatchStatus(savedMatch.status)
            : formatBracketMatchStatus(match.status)}
        </Badge>
      </div>
      <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1 sm:mt-2">
        <BracketEntrant
          archive={archive}
          isWinner={Boolean(match.winnerId && match.winnerId === match.home.playerId)}
          name={homeName}
          slot={match.home}
        />
        <span className="min-w-[2.25rem] whitespace-nowrap text-center text-[9px] font-bold tabular-nums text-white sm:text-[10px]">
          {savedMatch?.score
            ? `${savedMatch.score.home}–${savedMatch.score.away}`
            : 'vs'}
        </span>
        <BracketEntrant
          align="right"
          archive={archive}
          isWinner={Boolean(match.winnerId && match.winnerId === match.away.playerId)}
          name={awayName}
          slot={match.away}
        />
      </div>
    </div>
  )

  if (!savedMatch) return content
  return (
    <details className="group">
      <summary className="cursor-pointer list-none rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent [&::-webkit-details-marker]:hidden">
        {content}
      </summary>
      <div className="mt-1 rounded-xl border border-line bg-ink-950 p-3 text-[10px] leading-5 text-muted">
        <p className="font-semibold text-white">{formatMatchStage(savedMatch.stage)}</p>
        <p>
          {savedMatch.scheduledAt
            ? formatShortDateTime(savedMatch.scheduledAt)
            : 'No date or time recorded'}
        </p>
        {savedMatch.penaltyScore && (
          <p>
            Penalties: {savedMatch.penaltyScore.home}–{savedMatch.penaltyScore.away}
          </p>
        )}
        {match.winnerId && (
          <p className="mt-1 font-semibold text-accent">
            Advanced: {getEntrantName(
              match.home.playerId === match.winnerId ? match.home : match.away,
              archive,
            )}
          </p>
        )}
        <p className="mt-1">Full match controls are in Fixtures &amp; Results.</p>
      </div>
    </details>
  )
}

function BracketEntrant({
  align = 'left',
  archive,
  isWinner,
  name,
  slot,
}: {
  align?: 'left' | 'right'
  archive: TournamentArchive
  isWinner: boolean
  name: string
  slot: KnockoutEntrantSlot
}) {
  const teamName = slot.teamId
    ? archive.teamNamesById.get(slot.teamId) ?? 'Team unavailable'
    : 'Team not selected'

  return (
    <div className={`flex min-w-0 items-center gap-1 ${
      align === 'right' ? 'flex-row-reverse text-right' : ''
    }`}>
      {slot.teamId && (
        <TeamCrest
          name={teamName}
          path={archive.teamBadgePathsById.get(slot.teamId)}
        />
      )}
      <div className="min-w-0 flex-1">
        <p className={`truncate text-[11px] font-semibold ${
          isWinner ? 'text-accent' : slot.playerId ? 'text-white' : 'text-muted'
        }`}>
          {name}
        </p>
        {slot.playerId && (
          <p className="truncate text-[9px] text-muted">{teamName}</p>
        )}
      </div>
      {isWinner && (
        <span className="text-[8px] font-bold uppercase tracking-wide text-accent">
          Won
        </span>
      )}
    </div>
  )
}

function getEntrantName(
  slot: KnockoutEntrantSlot,
  archive: TournamentArchive,
): string {
  return slot.playerId
    ? archive.playersById.get(slot.playerId)?.displayName
      ?? 'Player details unavailable'
    : slot.resolved
      ? 'Bye'
      : 'To be determined'
}

function formatBracketStatus(status: KnockoutBracket['status']): string {
  const labels: Record<KnockoutBracket['status'], string> = {
    'awaiting-admin-resolution': 'Admin decision needed',
    'awaiting-playoffs': 'Playoffs in progress',
    'in-progress': 'Knockout in progress',
    completed: 'Champion decided',
  }
  return labels[status]
}

function formatBracketMatchStatus(
  status: KnockoutBracket['rounds'][number]['matches'][number]['status'],
): string {
  const labels: Record<typeof status, string> = {
    pending: 'Awaiting opponent',
    ready: 'Fixture ready',
    scheduled: 'Fixture scheduled',
    completed: 'Completed',
    bye: 'Bye',
    empty: 'No fixture',
  }
  return labels[status]
}
