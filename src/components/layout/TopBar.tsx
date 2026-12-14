import { LogOut, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/useAuth'
import { getAuthErrorMessage } from '../../utils/authErrors'

export function TopBar() {
  const { user, role, authError } = useAuth()
  const [logoutError, setLogoutError] = useState('')
  const [signingOut, setSigningOut] = useState(false)

  async function handleSignOut() {
    setSigningOut(true)
    setLogoutError('')
    try {
      const { signOut } = await import('../../services/authService')
      await signOut()
    } catch (error) {
      setLogoutError(getAuthErrorMessage(error))
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <>
      <header className="sticky top-0 z-10 flex min-h-[62px] items-center justify-between gap-3 border-b border-line/80 bg-ink-950/85 px-4 backdrop-blur-xl sm:px-7 lg:px-10">
        <p className="truncate text-[11px] font-semibold tracking-[0.16em] text-muted">
          COMPETITION WORKSPACE
        </p>
        <div className="flex min-w-0 items-center gap-2 sm:gap-4">
          <Link
            aria-label="Open account settings"
            className="flex min-w-0 items-center gap-2 rounded-xl px-2 py-1.5 text-muted outline-none transition hover:bg-white/[0.04] hover:text-white focus-visible:ring-2 focus-visible:ring-accent"
            to="/account"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-panel text-accent">
              <UserRound aria-hidden="true" size={15} />
            </span>
            <span className="hidden min-w-0 text-left sm:block">
              <span className="block max-w-[190px] truncate text-xs font-medium text-white">
                {user?.email ?? 'Account'}
              </span>
              <span className="mt-0.5 block text-[9px] uppercase tracking-[0.12em] text-muted">
                {role}
              </span>
            </span>
          </Link>
          <button
            aria-label="Sign out"
            className="grid size-9 shrink-0 place-items-center rounded-xl border border-line bg-panel text-muted outline-none transition hover:border-white/15 hover:text-white focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
            disabled={signingOut}
            onClick={() => void handleSignOut()}
            title="Sign out"
            type="button"
          >
            <LogOut aria-hidden="true" size={16} />
          </button>
        </div>
      </header>
      {(logoutError || authError) && (
        <p
          className="border-b border-red-400/20 bg-red-400/5 px-4 py-2 text-right text-xs text-red-200 sm:px-7 lg:px-10"
          role="alert"
        >
          {logoutError || authError}
        </p>
      )}
    </>
  )
}
