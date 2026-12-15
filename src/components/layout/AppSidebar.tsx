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
      <NavLink
        aria-label="Cousins Cup overview"
        className="flex w-fit items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-accent"
        to="/"
      >
        <span className="grid size-11 place-items-center rounded-xl border border-gold/30 bg-gold text-ink-950 shadow-[0_8px_28px_rgba(223,195,106,0.12)]">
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

      <div className="mb-2 mt-7 hidden px-3 text-[10px] font-bold tracking-[0.17em] text-muted md:block">
        WORKSPACE
      </div>
      <nav
        aria-label="Main navigation"
        className="app-nav-scroll mt-4 flex gap-1 overflow-x-auto pb-1 md:mt-0 md:flex-col md:overflow-visible md:pb-0"
      >
        {navigationItems.map(({ label, to, icon: Icon, end }) => (
          <NavLink
            end={end ?? false}
            key={to}
            to={to}
            className={({ isActive }) =>
              `group flex min-h-10 shrink-0 items-center gap-3 rounded-xl px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                isActive
                  ? 'border-l-2 border-gold bg-white/[0.07] pl-[10px] text-white'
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
                <span>{label}</span>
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
