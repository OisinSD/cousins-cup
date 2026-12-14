import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AuthPageFrame } from '../../components/auth/AuthPageFrame'
import { AuthSubmitButton } from '../../components/auth/AuthSubmitButton'
import { AuthTextField } from '../../components/auth/AuthTextField'
import { FormFeedback } from '../../components/auth/FormFeedback'
import { useAuth } from '../../auth/useAuth'
import { getAuthErrorMessage } from '../../utils/authErrors'
import { FirebaseError } from 'firebase/app'

export function ResetPasswordPage() {
  const { configured } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setSuccess('')
    const formData = new FormData(event.currentTarget)

    try {
      const { sendPasswordReset } = await import('../../services/authService')
      await sendPasswordReset(String(formData.get('email') ?? ''))
      setSuccess(
        'If an account exists for that email, a password reset link has been sent.',
      )
    } catch (requestError) {
      if (
        requestError instanceof FirebaseError
        && requestError.code === 'auth/user-not-found'
      ) {
        setSuccess(
          'If an account exists for that email, a password reset link has been sent.',
        )
        return
      }
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthPageFrame
      description="We’ll send a password reset link if an account is registered with that address."
      eyebrow="ACCOUNT RECOVERY"
      footer={
        <Link className="font-semibold text-accent hover:underline" to="/login">
          Back to sign in
        </Link>
      }
      title="Reset your password"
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
        <FormFeedback kind="error" message={error} />
        <FormFeedback kind="success" message={success} />
        <AuthSubmitButton busy={busy} disabled={!configured}>
          Send reset link
        </AuthSubmitButton>
      </form>
    </AuthPageFrame>
  )
}
