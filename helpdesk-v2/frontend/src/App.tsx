import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Layout from './components/Layout'
import { AuthProvider, useAuth } from './context/AuthContext'
import HomePage from './pages/HomePage'
import SubmitPage from './pages/SubmitPage'
import TrackPage from './pages/TrackPage'
import KbPage from './pages/KbPage'
import { LoginPage, RegisterMahasiswaPage, VerifyEmailPage } from './pages/AuthPages'
import DashboardPage from './pages/DashboardPage'
import TicketDetailPage from './pages/TicketDetailPage'
import ProblemsPage from './pages/ProblemsPage'
import ReportsPage from './pages/ReportsPage'
import {
  AdminLaptopDetailPage,
  AdminLaptopListPage,
  LaptopDetailPage,
  LaptopFormPage,
  LaptopListPage,
  LetterSettingsPage,
  VerifyLetterPage,
} from './pages/LaptopPages'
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

function RequireStaff({ children }: { children: JSX.Element }) {
  const { user, isStaff, isLoading } = useAuth()
  if (isLoading) return <p className="muted">Memeriksa sesi...</p>
  if (!user || !isStaff) return <Navigate to="/dashboard" replace />
  return children
}

/** Hanya untuk peran tertentu; selain itu kembali ke dashboard. */
function RequireRole({ allow, children }: { allow: 'lecturer' | 'admin' | 'superadmin'; children: JSX.Element }) {
  const { user, isLoading, isAdmin, isSuperadmin, isLecturer } = useAuth()
  if (isLoading) return <p className="muted">Memeriksa sesi...</p>
  if (!user) return <Navigate to="/login" replace />
  const ok = allow === 'lecturer' ? isLecturer : allow === 'admin' ? isAdmin : isSuperadmin
  return ok ? children : <Navigate to="/dashboard" replace />
}

export default function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/submit" element={<SubmitPage />} />
          <Route path="/track" element={<TrackPage />} />
          <Route path="/kb" element={<KbPage />} />
          <Route path="/login" element={<LoginPage title="Masuk Staf & Pengguna" />} />
          <Route path="/mahasiswa/login" element={<LoginPage title="Portal Mahasiswa" />} />
          <Route path="/dosen/login" element={<LoginPage title="Portal Dosen" />} />
          <Route path="/dosen" element={<Navigate to="/dashboard" replace />} />
          <Route path="/mahasiswa" element={<Navigate to="/dashboard" replace />} />
          <Route path="/mahasiswa/register" element={<RegisterMahasiswaPage />} />
          <Route path="/verifikasi-email" element={<VerifyEmailPage />} />
          <Route path="/dashboard" element={<RequireAuth><DashboardPage /></RequireAuth>} />
          <Route path="/tickets/:number" element={<RequireAuth><TicketDetailPage /></RequireAuth>} />
          <Route path="/problems" element={<RequireStaff><ProblemsPage /></RequireStaff>} />
          <Route path="/reports" element={<RequireStaff><ReportsPage /></RequireStaff>} />
          <Route path="/account" element={<RequireAuth><AccountPage /></RequireAuth>} />
          <Route path="/admin/catalog" element={<RequireRole allow="admin"><AdminCatalogPage /></RequireRole>} />
          <Route path="/admin/kb" element={<RequireRole allow="admin"><AdminKbPage /></RequireRole>} />
          <Route path="/admin/assets" element={<RequireRole allow="admin"><AdminAssetsPage /></RequireRole>} />
          <Route path="/admin/users" element={<RequireRole allow="admin"><AdminUsersPage /></RequireRole>} />
          <Route path="/admin/security" element={<RequireRole allow="admin"><AdminSecurityPage /></RequireRole>} />
          <Route path="/laptop" element={<RequireRole allow="lecturer"><LaptopListPage /></RequireRole>} />
          <Route path="/laptop/new" element={<RequireRole allow="lecturer"><LaptopFormPage /></RequireRole>} />
          <Route path="/laptop/:id" element={<RequireAuth><LaptopDetailPage /></RequireAuth>} />
          <Route path="/admin/laptop" element={<RequireRole allow="admin"><AdminLaptopListPage /></RequireRole>} />
          <Route path="/admin/laptop/:id" element={<RequireRole allow="admin"><AdminLaptopDetailPage /></RequireRole>} />
          <Route path="/admin/letter-settings" element={<RequireRole allow="superadmin"><LetterSettingsPage /></RequireRole>} />
          <Route path="/verifikasi/:code" element={<VerifyLetterPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </AuthProvider>
  )
}
