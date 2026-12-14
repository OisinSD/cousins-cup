import type { ReactNode } from 'react'

interface SurfaceCardProps {
  children: ReactNode
  className?: string
}

export function SurfaceCard({ children, className = '' }: SurfaceCardProps) {
  return (
    <section
      className={`rounded-2xl border border-line bg-panel ${className}`}
    >
      {children}
    </section>
  )
}
