import { Link } from 'react-router'
import { PageHeading } from '../components/ui/PageHeading'

export function NotFoundPage() {
  return (
    <div className="py-8">
      <PageHeading
        description="The page you’re looking for isn’t part of this workspace."
        eyebrow="404 / NOT FOUND"
        title="That route doesn’t exist."
      />
      <Link
        className="mt-6 inline-flex rounded-xl border border-line bg-panel px-4 py-2.5 text-sm font-medium text-white outline-none transition hover:bg-panel-raised focus-visible:ring-2 focus-visible:ring-accent"
        to="/"
      >
        Return to overview
      </Link>
    </div>
  )
}
