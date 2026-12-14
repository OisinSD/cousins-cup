import { ArrowLeft, CircleCheck, CircleX, Settings2 } from 'lucide-react'
import { Link } from 'react-router'
import { Badge } from '../components/ui/Badge'
import { PageHeading } from '../components/ui/PageHeading'
import { SurfaceCard } from '../components/ui/SurfaceCard'
import { useAuth } from '../auth/useAuth'
import { missingFirebaseVariables } from '../firebase/config'

export function SetupPage() {
  const { configured } = useAuth()

  return (
    <main className="mx-auto min-h-screen w-full max-w-3xl px-4 py-10 sm:px-6 sm:py-16">
      <Link
        className="mb-8 inline-flex items-center gap-2 text-xs font-medium text-muted outline-none transition hover:text-white focus-visible:ring-2 focus-visible:ring-accent"
        to="/login"
      >
        <ArrowLeft aria-hidden="true" size={15} />
        Back to sign in
      </Link>
      <PageHeading
        description="Connect the Firebase project before inviting players. The app does not use mock authentication or local demo accounts."
        eyebrow="PROJECT SETUP"
        title="Connect Firebase"
      />

      <SurfaceCard className="mt-7 p-5 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-white/[0.04] text-accent">
              <Settings2 aria-hidden="true" size={18} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Configuration status
              </h2>
              <p className="mt-1 text-xs text-muted">
                {configured
                  ? 'All required Firebase web configuration values are present.'
                  : 'Firebase configuration is incomplete.'}
              </p>
            </div>
          </div>
          <Badge tone={configured ? 'accent' : 'neutral'}>
            {configured ? 'READY TO SIGN IN' : 'SETUP REQUIRED'}
          </Badge>
        </div>

        {configured ? (
          <div className="mt-6 rounded-xl border border-accent/20 bg-accent/[0.05] p-4 text-sm text-accent">
            <p className="flex items-center gap-2 font-semibold">
              <CircleCheck aria-hidden="true" size={17} />
              Firebase configuration detected
            </p>
            <p className="mt-2 text-xs leading-5 text-muted">
              Make sure Email/Password sign-in is enabled and deploy the
              Firestore and Storage rules before using account features.
            </p>
            <Link
              className="mt-4 inline-flex rounded-lg bg-accent px-3.5 py-2 text-xs font-bold text-ink-950 outline-none hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent"
              to="/login"
            >
              Continue to sign in
            </Link>
          </div>
        ) : (
          <>
            <div
              className="mt-6 rounded-xl border border-amber-300/20 bg-amber-300/[0.05] p-4"
              role="status"
            >
              <p className="flex items-center gap-2 text-sm font-semibold text-amber-100">
                <CircleX aria-hidden="true" size={17} />
                Missing environment variables
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {missingFirebaseVariables.map((variable) => (
                  <li
                    className="rounded-lg border border-amber-100/10 bg-black/10 px-3 py-2 font-mono text-[11px] text-amber-100/80"
                    key={variable}
                  >
                    {variable}
                  </li>
                ))}
              </ul>
            </div>
            <ol className="mt-6 grid gap-4 text-xs leading-5 text-muted">
              <li>
                <span className="mr-2 font-semibold text-white">1.</span>
                Create a Firebase project, add a web app, enable Email/Password
                in Authentication, and create Firestore and Storage.
              </li>
              <li>
                <span className="mr-2 font-semibold text-white">2.</span>
                Copy <code className="font-mono text-accent">.env.example</code>{' '}
                to <code className="font-mono text-accent">.env.local</code> in
                the project root and fill in the web app configuration.
              </li>
              <li>
                <span className="mr-2 font-semibold text-white">3.</span>
                Restart the Vite development server. Environment variables are
                read when the server starts.
              </li>
              <li>
                <span className="mr-2 font-semibold text-white">4.</span>
                Deploy <code className="font-mono text-accent">firestore.rules</code>{' '}
                and <code className="font-mono text-accent">storage.rules</code>{' '}
                before creating accounts.
              </li>
            </ol>
          </>
        )}
      </SurfaceCard>
    </main>
  )
}
