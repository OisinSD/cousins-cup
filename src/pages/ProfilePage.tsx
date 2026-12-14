import { Camera, Check, UserRound } from 'lucide-react'
import { useEffect, useState, type FormEvent, type ChangeEvent } from 'react'
import { Navigate } from 'react-router'
import { useAuth } from '../auth/useAuth'
import { FormFeedback } from '../components/auth/FormFeedback'
import { AuthTextField } from '../components/auth/AuthTextField'
import { PageHeading } from '../components/ui/PageHeading'
import { SurfaceCard } from '../components/ui/SurfaceCard'
import {
  getPlayerProfile,
  updatePlayerDisplayName,
} from '../services/playerService'
import type { PlayerProfile } from '../types/domain'
import { getAuthErrorMessage } from '../utils/authErrors'

export function ProfilePage() {
  const { user, role } = useAuth()
  if (!user) return <Navigate replace to="/login" />

  return <AuthenticatedProfilePage role={role} user={user} />
}

function AuthenticatedProfilePage({
  role,
  user,
}: {
  role: 'admin' | 'player'
  user: NonNullable<ReturnType<typeof useAuth>['user']>
}) {
  const [profile, setProfile] = useState<PlayerProfile | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true

    void getPlayerProfile(user.uid)
      .then(async (result) => {
        if (!active) return
        setProfile(result)
        if (result?.avatarPath) {
          const { getAvatarDownloadUrl } = await import('../services/authService')
          const url = await getAvatarDownloadUrl(result.avatarPath)
          if (active) setAvatarUrl(url)
        }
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
  }, [user.uid])

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setSuccess('')
    const formData = new FormData(event.currentTarget)

    try {
      const displayName = String(formData.get('displayName') ?? '').trim()
      await updatePlayerDisplayName(user.uid, displayName)
      setProfile((current) => (current ? { ...current, displayName } : current))
      setSuccess('Your display name has been saved.')
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setBusy(false)
    }
  }

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0]
    event.currentTarget.value = ''
    if (!file || !profile) return

    setUploading(true)
    setError('')
    setSuccess('')
    try {
      const { getAvatarDownloadUrl, uploadPlayerAvatar } = await import(
        '../services/authService'
      )
      const result = await uploadPlayerAvatar(user, file, profile.avatarPath)
      const url = await getAvatarDownloadUrl(result.path)
      setProfile((current) =>
        current ? { ...current, avatarPath: result.path } : current,
      )
      setAvatarUrl(url)
      setSuccess(
        result.previousImageRemoved
          ? 'Your profile picture has been updated.'
          : 'Your profile picture was updated. The previous image could not be removed from Storage.',
      )
    } catch (requestError) {
      setError(getAuthErrorMessage(requestError))
    } finally {
      setUploading(false)
    }
  }

  if (loading) {
    return (
      <div className="py-12 text-sm text-muted" role="status">
        Loading your profile…
      </div>
    )
  }

  return (
    <>
      <PageHeading
        description="Manage the details associated with your Cousins Cup account."
        eyebrow="YOUR ACCOUNT"
        title="Profile settings"
      />

      <div className="mt-8 grid gap-4 lg:grid-cols-[0.8fr_1.2fr]">
        <SurfaceCard className="p-5 sm:p-6">
          <div className="flex items-center gap-4">
            <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl border border-line bg-ink-950 text-accent">
              {avatarUrl ? (
                <img
                  alt={`${profile?.displayName ?? 'Your'} profile`}
                  className="size-full object-cover"
                  src={avatarUrl}
                />
              ) : (
                <UserRound aria-hidden="true" size={26} strokeWidth={1.5} />
              )}
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-semibold text-white">
                {profile?.displayName ?? 'Player profile'}
              </p>
              <p className="mt-1 truncate text-xs text-muted">
                {profile ? `@${profile.username}` : user.email}
              </p>
            </div>
          </div>

          {profile ? (
            <>
              <label className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-white/[0.03] px-3.5 py-2.5 text-xs font-medium text-white outline-none transition hover:bg-white/[0.06] focus-within:ring-2 focus-within:ring-accent">
                <Camera aria-hidden="true" size={15} />
                {uploading ? 'Uploading…' : 'Change profile picture'}
                <input
                  accept="image/jpeg,image/png,image/webp"
                  aria-label="Upload profile picture"
                  className="sr-only"
                  disabled={uploading}
                  onChange={(event) => void handleAvatarChange(event)}
                  type="file"
                />
              </label>
              <p className="mt-2 text-[10px] leading-4 text-muted">
                JPG, PNG, or WebP. Maximum file size 5 MB.
              </p>
              <p className="mt-5 border-t border-line pt-4 text-xs text-muted">
                Member since{' '}
                <span className="font-medium text-white">
                  {profile.joinedAt.toLocaleDateString(undefined, {
                    month: 'long',
                    year: 'numeric',
                  })}
                </span>
              </p>
            </>
          ) : (
            <p className="mt-5 rounded-xl border border-amber-300/20 bg-amber-300/[0.05] p-3 text-xs leading-5 text-amber-100" role="alert">
              A player profile could not be found for this account. Contact an
              administrator to have the profile created.
            </p>
          )}
        </SurfaceCard>

        <SurfaceCard className="p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Check aria-hidden="true" className="text-accent" size={16} />
            <h2 className="text-sm font-semibold text-white">
              Account details
            </h2>
          </div>

          {profile && (
            <form
              className="mt-5 space-y-4"
              onSubmit={(event) => void handleSave(event)}
            >
              <AuthTextField
                autoComplete="name"
                defaultValue={profile.displayName}
                disabled={busy}
                id="displayName"
                label="Display name"
                maxLength={60}
                required
                type="text"
              />
              <AuthTextField
                autoComplete="username"
                defaultValue={`@${profile.username}`}
                disabled
                id="username"
                label="Username"
                type="text"
              />
              <AuthTextField
                autoComplete="email"
                defaultValue={user.email ?? ''}
                disabled
                id="email"
                label="Email address"
                type="email"
              />
              <p className="text-[10px] leading-4 text-muted">
                Username and email changes are not available here. Account
                security and access roles are managed separately.
              </p>
              <FormFeedback kind="error" message={error} />
              <FormFeedback kind="success" message={success} />
              <button
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent disabled:cursor-wait disabled:opacity-50"
                disabled={busy}
                type="submit"
              >
                {busy ? 'Saving…' : 'Save changes'}
              </button>
            </form>
          )}

          {!profile && error && (
            <p className="mt-5 rounded-xl border border-red-400/20 bg-red-400/[0.05] p-3 text-xs leading-5 text-red-200" role="alert">
              {error}
            </p>
          )}
          <p className="mt-5 border-t border-line pt-4 text-xs text-muted">
            Account role:{' '}
            <span className="font-semibold capitalize text-white">{role}</span>
          </p>
        </SurfaceCard>
      </div>
    </>
  )
}
