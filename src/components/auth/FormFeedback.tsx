interface FormFeedbackProps {
  message: string
  kind: 'error' | 'success'
}

export function FormFeedback({ message, kind }: FormFeedbackProps) {
  if (!message) return null

  return (
    <p
      className={
        kind === 'error'
          ? 'rounded-xl border border-red-400/20 bg-red-400/[0.06] px-3.5 py-3 text-xs leading-5 text-red-200'
          : 'rounded-xl border border-accent/20 bg-accent/[0.06] px-3.5 py-3 text-xs leading-5 text-accent'
      }
      role={kind === 'error' ? 'alert' : 'status'}
    >
      {message}
    </p>
  )
}
