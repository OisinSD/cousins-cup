import type { InputHTMLAttributes } from 'react'

interface AuthTextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string
  label: string
}

export function AuthTextField({
  id,
  label,
  className = '',
  ...inputProps
}: AuthTextFieldProps) {
  return (
    <label className="block" htmlFor={id}>
      <span className="mb-2 block text-xs font-medium text-white">{label}</span>
      <input
        className={`auth-input w-full rounded-xl border border-line bg-ink-950/70 px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-muted/55 focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
        id={id}
        name={id}
        {...inputProps}
      />
    </label>
  )
}
