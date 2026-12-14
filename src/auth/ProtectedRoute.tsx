import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from './useAuth'

export function ProtectedRoute() {
  const { user, loading, configured } = useAuth()
  const location = useLocation()

  if (!configured) {
    return <Navigate replace state={{ from: location }} to="/setup" />
  }

  if (loading) {
    return (
      <div
        aria-label="Checking your sign-in"
        className="grid min-h-screen place-items-center text-sm text-muted"
        role="status"
      >
        <span className="inline-flex items-center gap-3">
          <span className="size-2 animate-pulse rounded-full bg-accent" />
          Checking your session…
        </span>
      </div>
    )
  }

  if (!user) {
    return (
      <Navigate
        replace
        state={{ from: location }}
        to="/login"
      />
    )
  }

  return <Outlet />
}
