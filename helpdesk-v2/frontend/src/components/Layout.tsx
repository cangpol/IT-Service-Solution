import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function Layout() {
  const { user, isStaff, isAdmin, isSuperadmin, isLecturer, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/')
  }

  return (
    <>
      <div className="topstrip">
        <div className="wrap">
          <span><b>Universitas Pignatelli Triputra</b> · Biro Teknologi Informasi</span>
          <span>IT Helpdesk v2 (React + Rust + PostgreSQL)</span>
        </div>
      </div>
      <header className="header">
        <div className="wrap">
          <Link to="/" className="brand">
            <img src="/logo.png" alt="" width="42" height="42" />
            <div>
              IT Helpdesk
              <span>Universitas Pignatelli Triputra</span>
            </div>
          </Link>
          <nav className="nav" aria-label="Navigasi utama">
            <NavLink to="/submit">Buat Tiket</NavLink>
            <NavLink to="/track">Lacak Tiket</NavLink>
            <NavLink to="/kb">Bantuan</NavLink>
            {user ? (
              <>
                <NavLink to="/dashboard">Tiket</NavLink>
                {isLecturer && <NavLink to="/laptop">Permintaan Laptop</NavLink>}
                {isStaff && <NavLink to="/problems">Problem (RCA)</NavLink>}
                {isStaff && <NavLink to="/reports">Laporan KPI</NavLink>}
                {isAdmin && (
                  <>
                    <NavLink to="/admin/laptop">Permintaan Laptop</NavLink>
                    {isSuperadmin && <NavLink to="/admin/letter-settings">Penandatangan Surat</NavLink>}
                    <NavLink to="/admin/catalog">Katalog &amp; SLA</NavLink>
                    <NavLink to="/admin/kb">Artikel Bantuan</NavLink>
                    <NavLink to="/admin/assets">Aset IT</NavLink>
                    <NavLink to="/admin/users">Pengguna</NavLink>
                    <NavLink to="/admin/security">Audit</NavLink>
                  </>
                )}
                <NavLink to="/account" className="small muted">{user.full_name}</NavLink>
                <button className="btn sm ghost" onClick={handleLogout}>Keluar</button>
              </>
            ) : (
              <>
                <NavLink to="/dosen/login">Portal Dosen</NavLink>
                <NavLink to="/mahasiswa/login">Portal Mahasiswa</NavLink>
                <NavLink to="/login" className="btn sm">Masuk Staf</NavLink>
              </>
            )}
          </nav>
        </div>
      </header>
      <main>
        <div className="wrap">
          <Outlet />
        </div>
      </main>
      <footer className="footer">
        <div className="wrap row between">
          <span>© {new Date().getFullYear()} Universitas Pignatelli Triputra</span>
          <span>IT Helpdesk · Biro Teknologi Informasi</span>
        </div>
      </footer>
    </>
  )
}
