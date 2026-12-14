import type { ButtonHTMLAttributes } from 'react'

interface AuthSubmitButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  busy: boolean
  children: string
}

export function AuthSubmitButton({
  busy,
  children,
  disabled,
  ...buttonProps
}: AuthSubmitButtonProps) {
  return (
    <button
      className="mt-2 flex min-h-11 w-full items-center justify-center rounded-xl bg-accent px-4 text-sm font-bold text-ink-950 outline-none transition hover:bg-[#ddff89] focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-panel disabled:cursor-not-allowed disabled:opacity-45"
      disabled={busy || disabled}
      {...buttonProps}
    >
      {busy ? 'Please wait…' : children}
    </button>
  )
}
