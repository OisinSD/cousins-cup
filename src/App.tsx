import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { AppLayout } from './app/AppLayout'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { LoginPage } from './pages/auth/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { RegisterPage } from './pages/auth/RegisterPage'
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage'
import { SetupPage } from './pages/SetupPage'

const ProfilePage = lazy(() =>
  import('./pages/ProfilePage').then(({ ProfilePage: page }) => ({
    default: page,
  })),
)
const RecordsPage = lazy(() =>
  import('./pages/RecordsPage').then(({ RecordsPage: page }) => ({
    default: page,
  })),
)
const OverviewPage = lazy(() =>
  import('./pages/OverviewPage').then(({ OverviewPage: page }) => ({
    default: page,
  })),
)
const PlayersPage = lazy(() =>
  import('./pages/PlayersPage').then(({ PlayersPage: page }) => ({
    default: page,
  })),
)
const PlayerProfilePage = lazy(() =>
  import('./pages/PlayerProfilePage').then(({ PlayerProfilePage: page }) => ({
    default: page,
  })),
)
const HistoryPage = lazy(() =>
  import('./pages/HistoryPage').then(({ HistoryPage: page }) => ({
    default: page,
  })),
)
const TournamentArchivePage = lazy(() =>
  import('./pages/TournamentArchivePage').then(
    ({ TournamentArchivePage: page }) => ({ default: page }),
  ),
)
const TournamentsPage = lazy(() =>
  import('./pages/TournamentsPage').then(({ TournamentsPage: page }) => ({
    default: page,
  })),
)
const TournamentManagementPage = lazy(() =>
  import('./pages/TournamentManagementPage').then(
    ({ TournamentManagementPage: page }) => ({ default: page }),
  ),
)

function App() {
  return (
    <Suspense
      fallback={
        <div className="grid min-h-screen place-items-center text-sm text-muted" role="status">
          Loading Cousins Cup…
        </div>
      }
    >
      <Routes>
        <Route path="setup" element={<SetupPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="reset-password" element={<ResetPasswordPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AppLayout />}>
            <Route index element={<OverviewPage />} />
            <Route path="tournaments" element={<TournamentsPage />} />
            <Route
              path="tournaments/:tournamentId"
              element={<TournamentManagementPage />}
            />
            <Route path="players" element={<PlayersPage />} />
            <Route path="players/:playerId" element={<PlayerProfilePage />} />
            <Route path="history" element={<HistoryPage />} />
            <Route path="history/:tournamentId" element={<TournamentArchivePage />} />
            <Route path="records" element={<RecordsPage />} />
            <Route path="account" element={<ProfilePage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
        <Route path="*" element={<Navigate replace to="/" />} />
      </Routes>
    </Suspense>
  )
}

export default App
