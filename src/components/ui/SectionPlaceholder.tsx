import type { LucideIcon } from 'lucide-react'
import { Badge } from './Badge'
import { EmptyState } from './EmptyState'
import { PageHeading } from './PageHeading'

interface SectionPlaceholderProps {
  eyebrow: string
  title: string
  description: string
  icon: LucideIcon
  plannedPhase: string
  emptyTitle: string
  emptyDescription: string
}

export function SectionPlaceholder({
  eyebrow,
  title,
  description,
  icon,
  plannedPhase,
  emptyTitle,
  emptyDescription,
}: SectionPlaceholderProps) {
  return (
    <>
      <PageHeading
        description={description}
        eyebrow={eyebrow}
        title={title}
      />
      <section
        aria-label={`${title} preview`}
        className="mt-8 overflow-hidden rounded-3xl border border-dashed border-line bg-panel/55"
      >
        <div className="flex justify-center border-b border-line/80 py-4">
          <Badge>{plannedPhase}</Badge>
        </div>
        <EmptyState
          description={emptyDescription}
          icon={icon}
          title={emptyTitle}
        />
      </section>
    </>
  )
}
