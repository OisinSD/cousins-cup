import { ArrowRight, Plus, Trophy } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { AuthTextField } from '../components/auth/AuthTextField'
import { FormFeedback } from '../components/auth/FormFeedback'
import { AsyncState } from '../components/data/AsyncState'
import { Badge } from '../components/ui/Badge'
import { EmptyState } from '../components/ui/EmptyState'
import { PageHeading } from '../components/ui/PageHeading'
import { SurfaceCard } from '../components/ui/SurfaceCard'
import {
  getTournamentPage,
  type TournamentPage,
} from '../services/competitionReadService'
import { createTournament } from '../services/tournamentManagementService'
import type { Tournament, TournamentFormat } from '../types/domain'
import {
  formatTournamentFormat,
  formatTournamentStatus,
} from '../utils/competitionFormat'
import { getAuthErrorMessage } from '../utils/authErrors'

export function TournamentsPage() {
  const { role } = useAuth()
  const [tournaments, setTournaments] = useState<Tournament[]>([])
  const [cursor, setCursor] = useState<TournamentPage['cursor']>(null)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState('')
  const [moreError, setMoreError] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    let active = true
    void getTournamentPage(null)
      .then((page) => {
        if (!active) return
        setTournaments(page.tournaments)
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

  function refreshTournaments() {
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
      const page = await getTournamentPage(cursor)
      setTournaments((current) => [...current, ...page.tournaments])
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
      <PageHeading
        description="Set up a season, manage its player roster, and track its progress."
        eyebrow="COMPETITION"
        title="Tournaments"
      />

      {role === 'admin' ? (
        <CreateTournamentForm onCreated={refreshTournaments} />
      ) : (
        <div className="mt-6 rounded-2xl border border-line bg-panel p-4 text-xs leading-5 text-muted">
          Tournament creation and roster management are available to Cousins Cup
          administrators. You can still browse tournament details and archives.
        </div>
      )}

      <AsyncState
        error={error}
        loading={loading}
        loadingLabel="Loading tournaments…"
        onRetry={refreshTournaments}
      >
        <section aria-label="Tournament list" className="mt-8">
          {tournaments.length > 0 ? (
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {tournaments.map((tournament) => (
                <TournamentCard key={tournament.id} tournament={tournament} />
              ))}
            </div>
          ) : (
            <SurfaceCard>
              <EmptyState
                description={
                  role === 'admin'
                    ? 'Create a tournament to start a new Cousins Cup season.'
                    : 'Tournaments will appear here when an administrator creates a season.'
                }
                icon={Trophy}
                title="No tournaments yet"
              />
            </SurfaceCard>
          )}

          {moreError && (
            <p
              className="mt-4 rounded-xl border border-red-400/20 bg-red-400/[0.05] p-3 text-xs leading-5 text-red-100"
              role="alert"
            >
              Could not load more tournaments: {moreError}
            </p>
          )}
          {hasMore && (
            <button
              className="mx-auto mt-6 flex min-h-10 items-center gap-2 rounded-xl border border-line px-4 text-xs font-semibold text-white transition hover:bg-white/[0.05] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
              disabled={loadingMore}
              onClick={() => void handleLoadMore()}
              type="button"
            >
              {loadingMore ? 'Loading…' : 'Load more tournaments'}
            </button>
          )}
        </section>
      </AsyncState>
    </>
  )
}

function CreateTournamentForm({ onCreated }: { onCreated: () => void }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    setBusy(true)
    setError('')
    setSuccess('')

    try {
      const format = String(formData.get('format')) as TournamentFormat
      await createTournament({
        name: String(formData.get('name') ?? ''),
        year: Number(formData.get('year')),
        description: String(formData.get('description') ?? ''),
        format,
      })
      form.reset()
      setSuccess('Tournament created. You can now add players to its roster.')
      onCreated()
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SurfaceCard className="mt-6 p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent">
          <Plus aria-hidden="true" size={17} />
        </span>
        <div>
          <h2 className="text-sm font-semibold text-white">Create a tournament</h2>
          <p className="mt-1 text-xs leading-5 text-muted">
            Add the season details first, then choose which registered players
            are participating.
          </p>
        </div>
      </div>

      <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={(event) => void handleSubmit(event)}>
        <AuthTextField
          autoComplete="off"
          disabled={busy}
          id="name"
          label="Tournament name"
          maxLength={80}
          placeholder="Cousins Cup"
          required
          type="text"
        />
        <AuthTextField
          disabled={busy}
          id="year"
          label="Year"
          max={2200}
          min={1900}
          required
          type="number"
          defaultValue={new Date().getFullYear()}
        />
        <label className="block">
          <span className="mb-2 block text-xs font-medium text-white">
            Format
          </span>
          <select
            className="auth-input min-h-11 w-full rounded-xl border border-line bg-ink-950/70 px-3.5 text-sm text-white outline-none transition focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy}
            name="format"
            required
            defaultValue="group-stage"
          >
            <option value="group-stage">Group stage</option>
            <option value="round-robin">Round robin</option>
            <option value="knockout">Knockout</option>
          </select>
        </label>
        <label className="block sm:col-span-2">
          <span className="mb-2 block text-xs font-medium text-white">
            Description <span className="font-normal text-muted">(optional)</span>
          </span>
          <textarea
            className="auth-input min-h-20 w-full resize-y rounded-xl border border-line bg-ink-950/70 px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-muted/55 focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50"
            disabled={busy}
            maxLength={500}
            name="description"
            placeholder="Add any notes about this season."
            rows={3}
          />
        </label>
        <div className="space-y-3 sm:col-span-2">
          <FormFeedback kind="error" message={error} />
          <FormFeedback kind="success" message={success} />
          <button
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
            disabled={busy}
            type="submit"
          >
            <Plus aria-hidden="true" size={15} />
            {busy ? 'Creating…' : 'Create tournament'}
          </button>
        </div>
      </form>
    </SurfaceCard>
  )
}

function TournamentCard({ tournament }: { tournament: Tournament }) {
  const completed = tournament.status === 'completed'
  const to = completed
    ? `/history/${tournament.id}`
    : `/tournaments/${tournament.id}`

  return (
    <Link
      className="group rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-accent"
      to={to}
    >
      <SurfaceCard className="h-full p-5 transition group-hover:border-white/20 group-hover:bg-white/[0.04] sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <span className="grid size-10 place-items-center rounded-xl border border-line bg-white/[0.03] text-accent">
            <Trophy aria-hidden="true" size={18} />
          </span>
          <Badge tone={completed ? 'neutral' : 'accent'}>
            {formatTournamentStatus(tournament.status)}
          </Badge>
        </div>
        <h2 className="mt-5 text-base font-semibold text-white">
          {tournament.name}
        </h2>
        <p className="mt-1 text-xs text-muted">
          {tournament.year} · {formatTournamentFormat(tournament.format)}
        </p>
        {tournament.description && (
          <p className="mt-3 line-clamp-2 text-xs leading-5 text-muted">
            {tournament.description}
          </p>
        )}
        <span className="mt-5 flex items-center justify-between border-t border-line pt-4 text-xs font-semibold text-muted transition group-hover:text-white">
          {completed ? 'View season archive' : 'Manage tournament'}
          <ArrowRight aria-hidden="true" size={15} />
        </span>
      </SurfaceCard>
    </Link>
  )
}
