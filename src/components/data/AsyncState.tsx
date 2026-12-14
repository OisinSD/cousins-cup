import type { ReactNode } from 'react'
import { AlertCircle, LoaderCircle } from 'lucide-react'

interface AsyncStateProps {
  loading: boolean
  error: string
  onRetry: () => void
  loadingLabel: string
  children: ReactNode
}

export function AsyncState({
  loading,
  error,
  onRetry,
  loadingLabel,
  children,
}: AsyncStateProps) {
  if (loading) {
    return (
      <div
        className="flex items-center gap-3 py-12 text-sm text-muted"
        role="status"
      >
        <LoaderCircle aria-hidden="true" className="animate-spin text-accent" size={18} />
        {loadingLabel}
      </div>
    )
  }

  if (error) {
    return (
      <div
        className="mt-8 rounded-2xl border border-red-400/20 bg-red-400/[0.05] p-5"
        role="alert"
      >
        <div className="flex items-start gap-3">
          <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0 text-red-200" size={18} />
          <div>
            <p className="text-sm font-semibold text-red-100">
              This information could not be loaded
            </p>
            <p className="mt-2 text-xs leading-5 text-red-100/80">{error}</p>
            <button
              className="mt-4 rounded-lg border border-red-200/20 px-3 py-2 text-xs font-semibold text-red-100 transition hover:bg-red-100/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-200"
              onClick={onRetry}
              type="button"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    )
  }

  return children
}
