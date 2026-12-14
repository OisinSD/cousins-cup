import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { AuthPageFrame } from '../../components/auth/AuthPageFrame'
import { AuthPasswordField } from '../../components/auth/AuthPasswordField'
import { AuthSubmitButton } from '../../components/auth/AuthSubmitButton'
import { AuthTextField } from '../../components/auth/AuthTextField'
import { FormFeedback } from '../../components/auth/FormFeedback'
import { useAuth } from '../../auth/useAuth'
import { getAuthErrorMessage } from '../../utils/authErrors'

function getReturnPath(state: unknown): string {
  if (typeof state !== 'object' || state === null || !('from' in state)) {
    return '/'
  }
  const from = state.from
  if (
    typeof from === 'object'
    && from !== null
    && 'pathname' in from
    && typeof from.pathname === 'string'
    && from.pathname.startsWith('/')
    && !from.pathname.startsWith('//')
  ) {
    return from.pathname
  }
  return '/'
}

export function LoginPage() {
  const { configured, authError } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const formData = new FormData(event.currentTarget)

    try {
      const { signIn } = await import('../../services/authService')
      await signIn(
        String(formData.get('email') ?? ''),
        String(formData.get('password') ?? ''),
      )
      navigate(getReturnPath(location.state), { replace: true })
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthPageFrame
      description="Sign in to your private tournament workspace."
      eyebrow="WELCOME BACK"
      footer={
        <>
          New to the Cup?{' '}
          <Link className="font-semibold text-accent hover:underline" to="/register">
            Create an account
          </Link>
        </>
      }
      title="Sign in"
    >
      <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
        <AuthTextField
          autoComplete="email"
          disabled={!configured || busy}
          id="email"
          label="Email address"
          placeholder="you@example.com"
          required
          type="email"
        />
        <AuthPasswordField
          autoComplete="current-password"
          disabled={!configured || busy}
          id="password"
          label="Password"
        />
        <div className="flex justify-end">
          <Link
            className="text-xs font-medium text-muted outline-none transition hover:text-accent focus-visible:underline"
            to="/reset-password"
          >
            Forgot password?
          </Link>
        </div>
        <FormFeedback kind="error" message={error || authError} />
        <AuthSubmitButton busy={busy} disabled={!configured}>
          Sign in
        </AuthSubmitButton>
      </form>
    </AuthPageFrame>
  )
}
