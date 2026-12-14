import { Search, UserRound, UsersRound } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AsyncState } from '../components/data/AsyncState'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeading } from '../components/ui/PageHeading'
import { SurfaceCard } from '../components/ui/SurfaceCard'
import { getPlayerDirectoryData } from '../services/competitionReadService'
import type { PlayerProfile } from '../types/domain'
import { getAuthErrorMessage } from '../utils/authErrors'

export function PlayersPage() {
  const [players, setPlayers] = useState<PlayerProfile[]>([])
  const [search, setSearch] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    void getPlayerDirectoryData()
      .then((result) => {
        if (active) setPlayers(result)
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

  const filteredPlayers = useMemo(() => {
    const term = search.trim().toLocaleLowerCase()
    if (!term) return players
    return players.filter((player) =>
      `${player.displayName} ${player.username}`.toLocaleLowerCase().includes(term),
    )
  }, [players, search])

  return (
    <>
      <PageHeading
        description="Find a player and explore their Cousins Cup career and tournament history."
        eyebrow="THE LINEUP"
        title="Players"
      />

      <AsyncState
        error={error}
        loading={loading}
        loadingLabel="Loading player directory…"
        onRetry={handleRetry}
      >
        <div className="mt-8">
          <label className="relative block max-w-md">
            <span className="sr-only">Search players by name or username</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
              size={16}
            />
            <input
              autoComplete="off"
              className="min-h-11 w-full rounded-xl border border-line bg-panel pl-10 pr-4 text-sm text-white outline-none placeholder:text-muted focus:border-accent/50 focus:ring-2 focus:ring-accent/20"
              onChange={(event) => setSearch(event.currentTarget.value)}
              placeholder="Search players"
              type="search"
              value={search}
            />
          </label>

          <div className="mb-4 mt-6 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">
              Player directory
            </h2>
            <span className="text-[11px] text-muted">
              {filteredPlayers.length} {filteredPlayers.length === 1 ? 'player' : 'players'}
            </span>
          </div>

          {filteredPlayers.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {filteredPlayers.map((player) => (
                <Link
                  className="group rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  key={player.id}
                  to={`/players/${player.id}`}
                >
                  <SurfaceCard className="flex h-full items-center gap-4 p-4 transition group-hover:border-white/20 group-hover:bg-white/[0.04] sm:p-5">
                    <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-line bg-white/[0.03] text-accent">
                      <UserRound aria-hidden="true" size={20} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-white">
                        {player.displayName}
                      </span>
                      <span className="mt-1 block truncate text-xs text-muted">
                        @{player.username}
                      </span>
                    </span>
                    <UsersRound
                      aria-hidden="true"
                      className="shrink-0 text-muted transition group-hover:text-accent"
                      size={16}
                    />
                  </SurfaceCard>
                </Link>
              ))}
            </div>
          ) : (
            <SurfaceCard>
              <EmptyState
                description={
                  players.length === 0
                    ? 'Player profiles will appear here when people join Cousins Cup.'
                    : `No players match “${search.trim()}”. Try another name or username.`
                }
                icon={UsersRound}
                title={players.length === 0 ? 'No players yet' : 'No matches found'}
              />
            </SurfaceCard>
          )}
        </div>
      </AsyncState>
    </>
  )
}
