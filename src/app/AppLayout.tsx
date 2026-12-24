import { Outlet } from 'react-router'
import { AppSidebar } from '../components/layout/AppSidebar'
import { TopBar } from '../components/layout/TopBar'

export function AppLayout() {
  return (
    <div className="min-h-screen md:flex">
      <a
        className="sr-only z-50 rounded-lg bg-accent px-4 py-2 font-semibold text-[#18251c] focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
        href="#main-content"
      >
        Skip to content
      </a>
      <AppSidebar />
      <div className="min-w-0 flex-1">
        <TopBar />
        <main
          className="mx-auto w-full max-w-[1440px] px-4 pb-[calc(4.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-7 sm:pt-8 md:pb-12 md:pt-10 lg:px-10"
          id="main-content"
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}
