import {
  Archive,
  BarChart3,
  LayoutDashboard,
  Settings2,
  Trophy,
  UsersRound,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { NavLink } from 'react-router'
import { TopBar } from './TopBar'

const navigationItems: {
  label: string
  to: string
  icon: LucideIcon
  end?: boolean
}[] = [
  { label: 'Overview', to: '/', icon: LayoutDashboard, end: true },
  { label: 'Tournaments', to: '/tournaments', icon: Trophy },
  { label: 'Players', to: '/players', icon: UsersRound },
  { label: 'History', to: '/history', icon: Archive },
  { label: 'Records', to: '/records', icon: BarChart3 },
  { label: 'Account', to: '/account', icon: Settings2 },
]

export function AppSidebar() {
  return (
    <aside className="border-b border-line bg-rail px-4 py-4 md:sticky md:top-0 md:flex md:h-screen md:w-[252px] md:shrink-0 md:flex-col md:border-b-0 md:border-r md:px-5 md:py-7">
      <div className="flex items-center justify-between gap-2">
        <NavLink
          aria-label="Cousins Cup overview"
          className="flex w-fit items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent"
          to="/"
        >
          <span className="grid size-11 place-items-center rounded-xl border border-gold/30 bg-gold text-[#18251c] shadow-[0_8px_28px_rgba(223,195,106,0.12)]">
            <Trophy aria-hidden="true" size={21} strokeWidth={2.2} />
          </span>
          <span>
            <span className="block text-[15px] font-bold tracking-[0.01em] text-white">
              Cousins Cup
            </span>
            <span className="mt-0.5 block text-[9px] font-semibold tracking-[0.2em] text-muted">
              TOURNAMENT HUB
            </span>
          </span>
        </NavLink>
        <TopBar variant="mobile" />
      </div>

      <div className="mb-2 mt-7 hidden px-3 text-[10px] font-bold tracking-[0.17em] text-muted md:block">
        WORKSPACE
      </div>
      <nav
        aria-label="Main navigation"
        className="app-nav-scroll fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 items-stretch border-t border-line bg-rail/95 px-1 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom))] backdrop-blur-xl md:static md:mt-0 md:flex md:flex-col md:overflow-visible md:border-0 md:bg-transparent md:px-0 md:py-0 md:backdrop-blur-none"
      >
        {navigationItems.map(({ label, to, icon: Icon, end }) => (
          <NavLink
            end={end ?? false}
            key={to}
            to={to}
            className={({ isActive }) =>
              `group flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 overflow-hidden rounded-lg border-t-2 border-transparent px-0.5 text-[9px] font-medium leading-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent md:min-h-10 md:flex-row md:gap-3 md:rounded-xl md:border-t-0 md:px-3 md:text-[13px] md:leading-normal ${
                isActive
                  ? 'border-gold bg-gold/[0.08] text-white md:border-l-2 md:bg-white/[0.07] md:pl-[10px]'
                  : 'text-muted hover:bg-white/[0.04] hover:text-white'
              }`
            }
          >
            {({ isActive }) => (
              <>
                <Icon
                  aria-hidden="true"
                  className={
                    isActive
                      ? 'text-accent'
                      : 'text-muted transition-colors group-hover:text-white'
                  }
                  size={17}
                  strokeWidth={1.8}
                />
                <span className="w-full truncate text-center md:w-auto md:text-left">
                  {label}
                </span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="ml-auto hidden size-1.5 rounded-full bg-accent md:block"
                  />
                )}
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="mt-auto hidden border-t border-line pt-5 md:block">
        <p className="px-3 text-xs leading-5 text-muted">
          A home for the annual family tournament.
        </p>
        <p className="mt-3 px-3 text-[10px] font-semibold tracking-[0.14em] text-muted/70">
          COUSINS CUP
        </p>
      </div>
    </aside>
  )
}
