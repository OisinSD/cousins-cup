import type { ReactNode } from 'react'
import { SurfaceCard } from '../ui/SurfaceCard'

interface MetricCardProps {
  label: string
  value: string | number
  detail?: string
  icon?: ReactNode
}

export function MetricCard({ label, value, detail, icon }: MetricCardProps) {
  return (
    <SurfaceCard className="p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[10px] font-bold tracking-[0.14em] text-muted">
          {label}
        </p>
        {icon && <span className="text-accent">{icon}</span>}
      </div>
      <p className="mt-3 text-2xl font-semibold tracking-tight text-white">
        {value}
      </p>
      {detail && <p className="mt-1 text-[11px] text-muted">{detail}</p>}
    </SurfaceCard>
  )
}
