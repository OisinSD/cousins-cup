import type { LucideIcon } from 'lucide-react'

interface EmptyStateProps {
  icon: LucideIcon
  title: string
  description: string
}

export function EmptyState({
  icon: Icon,
  title,
  description,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-5 py-10 text-center sm:py-12">
      <span className="mb-4 grid size-12 place-items-center rounded-2xl border border-line bg-white/[0.03] text-accent">
        <Icon aria-hidden="true" size={20} strokeWidth={1.7} />
      </span>
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      <p className="mt-2 max-w-md text-xs leading-5 text-muted">{description}</p>
    </div>
  )
}
