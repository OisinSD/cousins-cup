import { Trophy } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/useAuth'

interface AuthPageFrameProps {
  eyebrow: string
  title: string
  description: string
  children: ReactNode
  footer: ReactNode
}

export function AuthPageFrame({
  eyebrow,
  title,
  description,
  children,
  footer,
}: AuthPageFrameProps) {
  const { configured } = useAuth()

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10 sm:px-6">
      <div className="w-full max-w-[440px]">
        <Link
          className="mx-auto mb-8 flex w-fit items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent"
          to={configured ? '/' : '/setup'}
        >
          <span className="grid size-10 place-items-center rounded-xl bg-accent text-ink-950">
            <Trophy aria-hidden="true" size={19} strokeWidth={2.2} />
          </span>
          <span className="text-sm font-bold text-white">Cousins Cup</span>
        </Link>

        <section className="rounded-3xl border border-line bg-panel p-6 shadow-[0_24px_100px_rgba(0,0,0,0.28)] sm:p-8">
          <p className="text-[10px] font-bold tracking-[0.2em] text-accent">
            {eyebrow}
          </p>
          <h1 className="mt-3 text-2xl font-semibold tracking-[-0.04em] text-white">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-muted">{description}</p>

          {!configured && (
            <div
              className="mt-5 rounded-xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-xs leading-5 text-amber-100"
              role="status"
            >
              Firebase is not configured. Authentication is disabled until setup
              is complete.{' '}
              <Link className="font-semibold underline underline-offset-2" to="/setup">
                View setup instructions
              </Link>
            </div>
          )}

          <div className="mt-6">{children}</div>
          <div className="mt-6 border-t border-line pt-5 text-center text-xs text-muted">
            {footer}
          </div>
        </section>

        <p className="mt-6 text-center text-[10px] font-medium tracking-[0.12em] text-muted/70">
          A PRIVATE SPACE FOR THE COUSINS CUP
        </p>
      </div>
    </main>
  )
}
