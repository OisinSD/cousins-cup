import { Archive, ChevronDown, Trophy } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import type { DocumentData, QueryDocumentSnapshot } from 'firebase/firestore'
import { AsyncState } from '../components/data/AsyncState'
import { EmptyState } from '../components/ui/EmptyState'
import { SurfaceCard } from '../components/ui/SurfaceCard'
import winnerImage from '../assets/CousinsCupWinner2024.png'
import {
  getTournamentPage,
  getTournamentWinners,
  type TournamentPage,
} from '../services/competitionReadService'
import type { PlayerProfile, Tournament } from '../types/domain'
import { formatTournamentFormat } from '../utils/competitionFormat'
import { getAuthErrorMessage } from '../utils/authErrors'

export function HistoryPage() {
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [winners, setWinners] = useState<ReadonlyMap<string, PlayerProfile>>(new Map())
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const [moreError, setMoreError] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    void getTournamentPage(null)
      .then(async (page) => {
        const completed = page.tournaments.filter(
          (tournament) => tournament.status === 'completed',
        )
        const pageWinners = await getTournamentWinners(completed)
        if (!active) return
        setTournaments(completed)
        setWinners(pageWinners)
        setCursor(page.cursor)
        setHasMore(page.hasMore)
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
    setMoreError('')
    setReload((value) => value + 1)
  }

  async function handleLoadMore() {
    if (!cursor || loadingMore) return
    setLoadingMore(true)
    setMoreError('')
    try {
      const page: TournamentPage = await getTournamentPage(cursor)
      const completed = page.tournaments.filter(
        (tournament) => tournament.status === 'completed',
      )
      const pageWinners = await getTournamentWinners(completed)
      setTournaments((current) => [...current, ...completed])
      setWinners((current) => new Map([...current, ...pageWinners]))
      setCursor(page.cursor)
      setHasMore(page.hasMore)
    } catch (requestError) {
      setMoreError(getAuthErrorMessage(requestError))
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <>
      <header className="relative isolate overflow-hidden border border-gold/20 bg-panel px-5 py-7 sm:px-8 sm:py-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 z-0 flex w-[75%] items-center justify-end"
        >
          <img
            alt=""
            className="h-full w-full object-cover object-right opacity-35"
            decoding="async"
            loading="lazy"
            src={winnerImage}
            style={{
              maskImage:
                'linear-gradient(to right, transparent 0%, black 35%, black 100%)',
              WebkitMaskImage:
                'linear-gradient(to right, transparent 0%, black 35%, black 100%)',
            }}
          />
        </div>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] bg-gradient-to-r from-[#121a15] via-[#121a15]/90 to-[#121a15]/25"
        />
        <div className="relative z-10 max-w-2xl">
          <p className="text-[10px] font-black tracking-[0.22em] text-gold">
            THE ARCHIVE
          </p>
          <h1 className="mt-3 text-3xl font-black tracking-[-0.05em] text-white sm:text-4xl">
            Cousins Cup
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
            Every winner and loser will not be forgotten ha
          </p>
        </div>
      </header>

      <AsyncState
        error={error}
        loading={loading}
        loadingLabel="Loading tournament archive…"
        onRetry={handleRetry}
      >
        <section aria-label="Archived tournaments" className="mt-8">
          {tournaments.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {tournaments.map((tournament) => {
                const winner = winners.get(tournament.id)
                return (
                  <Link
                    className="group rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    key={tournament.id}
                    to={`/history/${tournament.id}`}
                  >
                    <SurfaceCard className={`flex h-full flex-col p-5 transition group-hover:border-white/20 group-hover:bg-white/[0.04] sm:p-6 ${
                      winner ? 'border-gold/30 bg-gold/[0.025]' : ''
                    }`}>
                      <div className="flex items-start justify-between gap-3">
                        <span className="grid size-10 place-items-center rounded-xl border border-line bg-white/[0.03] text-accent">
                          <Archive aria-hidden="true" size={18} />
                        </span>
                        <span className="text-sm font-semibold tabular-nums text-muted">
                          {tournament.year}
                        </span>
                      </div>
                      <h2 className="mt-5 text-base font-semibold text-white">
                        {tournament.name}
                      </h2>
                      <p className="mt-1 text-xs text-muted">
                        {formatTournamentFormat(tournament.format)}
                        {tournament.participantCount !== undefined
                          ? ` · ${tournament.participantCount} players`
                          : ''}
                      </p>
                      <div className="mt-5 flex min-h-11 items-center gap-2 border-t border-line pt-4 text-xs">
                        <Trophy aria-hidden="true" className={`shrink-0 ${
                          winner ? 'text-gold' : 'text-accent'
                        }`} size={15} />
                        {winner ? (
                          <span className="truncate font-medium text-white">
                            Cup champion: {winner.displayName}
                          </span>
                        ) : (
                          <span className="text-muted">
                            Champion details not recorded
                          </span>
                        )}
                      </div>
                    </SurfaceCard>
                  </Link>
                )
              })}
            </div>
          ) : (
            <SurfaceCard>
              <EmptyState
                description={
                  hasMore
                    ? 'No completed seasons were found on this page. Load more to check earlier records.'
                    : 'No completed seasons yet. They will be collected here when a Cup is complete.'
                }
                icon={Archive}
                title={
                  hasMore
                    ? 'No completed seasons on this page'
                    : 'No archived Cups yet'
                }
              />
            </SurfaceCard>
          )}

          {moreError && (
            <p className="mt-4 rounded-xl border border-red-400/20 bg-red-400/[0.05] p-3 text-xs leading-5 text-red-100" role="alert">
              Could not load the next archive page: {moreError}
            </p>
          )}
          {hasMore && (
            <button
              className="mx-auto mt-6 flex min-h-10 items-center gap-2 rounded-xl border border-line px-4 text-xs font-semibold text-white transition hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
              disabled={loadingMore}
              onClick={() => void handleLoadMore()}
              type="button"
            >
              {loadingMore ? 'Loading…' : 'Load more seasons'}
              {!loadingMore && <ChevronDown aria-hidden="true" size={15} />}
            </button>
          )}
        </section>
      </AsyncState>
    </>
  )
}
