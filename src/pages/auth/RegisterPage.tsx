import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { AuthPageFrame } from '../../components/auth/AuthPageFrame'
import { AuthPasswordField } from '../../components/auth/AuthPasswordField'
import { AuthSubmitButton } from '../../components/auth/AuthSubmitButton'
import { AuthTextField } from '../../components/auth/AuthTextField'
import { FormFeedback } from '../../components/auth/FormFeedback'
import { useAuth } from '../../auth/useAuth'
import { getAuthErrorMessage } from '../../utils/authErrors'

export function RegisterPage() {
  const { configured } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const formData = new FormData(event.currentTarget)

    try {
      const { registerAccount } = await import('../../services/authService')
      await registerAccount({
        displayName: String(formData.get('displayName') ?? ''),
        username: String(formData.get('username') ?? ''),
        email: String(formData.get('email') ?? ''),
        password: String(formData.get('password') ?? ''),
      })
      navigate('/', { replace: true })
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthPageFrame
      description="Create your account and join the private Cousins Cup workspace."
      eyebrow="JOIN THE LINEUP"
      footer={
        <>
          Already have an account?{' '}
          <Link className="font-semibold text-accent hover:underline" to="/login">
            Sign in
          </Link>
        </>
      }
      title="Create your account"
    >
      <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)}>
        <AuthTextField
          autoComplete="name"
          disabled={!configured || busy}
          id="displayName"
          label="Display name"
          maxLength={60}
          placeholder="How should we call you?"
          required
          type="text"
        />
        <AuthTextField
          autoCapitalize="none"
          autoComplete="username"
          disabled={!configured || busy}
          id="username"
          label="Username"
          maxLength={20}
          pattern="[A-Za-z0-9_]{3,20}"
          placeholder="3–20 letters, numbers, or underscores"
          required
          type="text"
        />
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
          autoComplete="new-password"
          disabled={!configured || busy}
          id="password"
          label="Password"
          minLength={8}
        />
        <FormFeedback kind="error" message={error} />
        <AuthSubmitButton busy={busy} disabled={!configured}>
          Create account
        </AuthSubmitButton>
        <p className="text-center text-[11px] leading-5 text-muted">
          Accounts receive player access by default. Admin access is granted
          separately by an administrator.
        </p>
      </form>
    </AuthPageFrame>
  )
}
