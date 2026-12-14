export function normalizeUsername(value: string): string {
  return value.trim().toLowerCase()
}

export function validateUsername(value: string): string | null {
  const username = normalizeUsername(value)
  return /^[a-z0-9_]{3,20}$/.test(username)
    ? null
    : 'Use 3–20 letters, numbers, or underscores for your username.'
}

export function validateDisplayName(value: string): string | null {
  const displayName = value.trim()
  return displayName.length >= 1 && displayName.length <= 60
    ? null
    : 'Display name must be between 1 and 60 characters.'
}
