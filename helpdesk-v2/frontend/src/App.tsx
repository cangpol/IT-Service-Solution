import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import { AuthProvider, useAuth } from './context/AuthContext'
import HomePage from './pages/HomePage'
import SubmitPage from './pages/SubmitPage'
import TrackPage from './pages/TrackPage'
import KbPage from './pages/KbPage'
import { LoginPage } from './pages/AuthPages'
import DashboardPage, { RequesterDashboard } from './pages/DashboardPage'
import TicketsPage from './pages/TicketsPage'
import AdminSpecsPage from './pages/AdminSpecsPage'
import TicketDetailPage from './pages/TicketDetailPage'
import ProblemsPage from './pages/ProblemsPage'
import ChangesPage from './pages/ChangesPage'
import ReportsPage from './pages/ReportsPage'
import {
  AdminLaptopDetailPage,
  AdminLaptopListPage,
  LaptopFormPage,
  LaptopTrackPage,
  LetterSettingsPage,
  VerifyLetterPage,
} from './pages/LaptopPages'
import { AdminLicensePage, LicensePage } from './pages/LicensePages'
import AdminAssetsPage from './pages/AdminAssetsPage'
import AdminCatalogPage from './pages/AdminCatalogPage'
import AdminKbPage from './pages/AdminKbPage'
import {
  AccountPage,
  AdminSecurityPage,
  AdminUsersPage,
} from './pages/AdminPages'

function RequireAuth({ children }: { children: JSX.Element }) {
  const { user, isLoading } = useAuth()
  const { pathname } = useLocation()
  if (isLoading) return <p className="muted">Memeriksa sesi...</p>
  if (!user) return <Navigate to="/login" replace />
  if (user.force_password_reset && pathname !== '/account') return <Navigate to="/account" replace />
  return children
}

/** Teknisi, Admin, Superadmin. Peran lain diarahkan ke dashboard-nya. */
function RequireStaff({ children }: { children: JSX.Element }) {
  const { user, isStaff } = useAuth()
  return <RequireAuth>{user && !isStaff ? <Navigate to="/dashboard" replace /> : children}</RequireAuth>
}

function Dashboard() {
  return useAuth().isStaff ? <DashboardPage /> : <RequesterDashboard />
}

/** Hanya Admin/Superadmin, atau khusus Superadmin. */
function RequireRole({ allow, children }: { allow: 'admin' | 'superadmin'; children: JSX.Element }) {
  const { user, isLoading, isAdmin, isSuperadmin } = useAuth()
  if (isLoading) return <p className="muted">Memeriksa sesi...</p>
  if (!user) return <Navigate to="/login" replace />
  return (allow === 'admin' ? isAdmin : isSuperadmin) ? children : <Navigate to="/dashboard" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/submit" element={<SubmitPage />} />
          <Route path="/track" element={<TrackPage />} />
          <Route path="/blog" element={<KbPage />} />
          <Route path="/kb" element={<Navigate to="/blog" replace />} />
          <Route path="/dashboard" element={<RequireAuth><Dashboard /></RequireAuth>} />
          <Route path="/tickets" element={<RequireStaff><TicketsPage /></RequireStaff>} />
          <Route path="/tickets/:number" element={<RequireStaff><TicketDetailPage /></RequireStaff>} />
          <Route path="/problems" element={<RequireStaff><ProblemsPage /></RequireStaff>} />
          <Route path="/changes" element={<RequireStaff><ChangesPage /></RequireStaff>} />
          <Route path="/reports" element={<RequireStaff><ReportsPage /></RequireStaff>} />
          <Route path="/account" element={<RequireAuth><AccountPage /></RequireAuth>} />
          <Route path="/admin/catalog" element={<RequireRole allow="admin"><AdminCatalogPage /></RequireRole>} />
          <Route path="/admin/kb" element={<RequireRole allow="admin"><AdminKbPage /></RequireRole>} />
          <Route path="/admin/assets" element={<RequireRole allow="admin"><AdminAssetsPage /></RequireRole>} />
          <Route path="/admin/users" element={<RequireRole allow="admin"><AdminUsersPage /></RequireRole>} />
          <Route path="/admin/security" element={<RequireRole allow="admin"><AdminSecurityPage /></RequireRole>} />
          <Route path="/lisensi" element={<LicensePage />} />
          <Route path="/admin/license" element={<RequireRole allow="admin"><AdminLicensePage /></RequireRole>} />
          <Route path="/laptop" element={<LaptopFormPage />} />
          <Route path="/laptop/lacak" element={<LaptopTrackPage />} />
          <Route path="/admin/laptop" element={<RequireRole allow="admin"><AdminLaptopListPage /></RequireRole>} />
          <Route path="/admin/laptop/:id" element={<RequireRole allow="admin"><AdminLaptopDetailPage /></RequireRole>} />
          <Route path="/admin/laptop-specs" element={<RequireRole allow="admin"><AdminSpecsPage /></RequireRole>} />
          <Route path="/admin/letter-settings" element={<RequireRole allow="superadmin"><LetterSettingsPage /></RequireRole>} />
          <Route path="/verifikasi/:code" element={<VerifyLetterPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
