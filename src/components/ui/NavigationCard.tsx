import { ArrowUpRight } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { Link } from 'react-router'

interface NavigationCardProps {
  to: string
  icon: LucideIcon
  title: string
  description: string
}

export function NavigationCard({
  to,
  icon: Icon,
  title,
  description,
}: NavigationCardProps) {
  return (
    <Link
      className="group rounded-2xl border border-line bg-panel p-4 outline-none transition-colors hover:border-white/15 hover:bg-panel-raised focus-visible:ring-2 focus-visible:ring-accent"
      to={to}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-9 place-items-center rounded-xl bg-white/[0.04] text-accent">
          <Icon aria-hidden="true" size={17} strokeWidth={1.8} />
        </span>
        <ArrowUpRight
          aria-hidden="true"
          className="text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-white"
          size={16}
        />
      </div>
      <h3 className="mt-4 text-sm font-semibold text-white">{title}</h3>
      <p className="mt-1 text-xs leading-5 text-muted">{description}</p>
    </Link>
  )
}
