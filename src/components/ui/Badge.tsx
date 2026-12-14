import type { ReactNode } from 'react'

interface BadgeProps {
  children: ReactNode
  tone?: 'neutral' | 'accent' | 'info' | 'warning'
}

export function Badge({ children, tone = 'neutral' }: BadgeProps) {
  const toneClasses = {
    accent: 'border-accent/20 bg-accent/10 text-accent',
    info: 'border-sky-300/20 bg-sky-300/[0.08] text-sky-100',
    neutral: 'border-line bg-white/[0.03] text-muted',
    warning: 'border-amber-300/20 bg-amber-300/[0.08] text-amber-100',
  } satisfies Record<NonNullable<BadgeProps['tone']>, string>

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-[0.08em] ${toneClasses[tone]}`}
    >
      {children}
    </span>
  )
}
