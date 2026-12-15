import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { ROLE_LABELS } from '../api/client'
import { useAuth } from '../context/AuthContext'

const Brand = () => (
  <Link to="/" className="brand">
    <img src="/logo.png" alt="" width="42" height="42" />
    <div>
      IT Helpdesk
      <span>Universitas Pignatelli Triputra</span>
    </div>
  </Link>
)

/** Pengelola memakai sidebar; pengunjung memakai header publik. */
export default function Layout() {
  const { user, isAdmin, isSuperadmin, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = async () => {
    await logout()
    navigate('/')
  }

  if (!user) {
    return (
      <>
        <div className="topstrip">
          <div className="wrap">
            <span><b>Universitas Pignatelli Triputra</b> · Biro Teknologi Informasi</span>
            <span>IT Helpdesk</span>
          </div>
        </div>
        <header className="header">
          <div className="wrap">
            <Brand />
            <nav className="nav" aria-label="Navigasi utama">
              <NavLink to="/submit">Buat Tiket</NavLink>
              <NavLink to="/track">Lacak Tiket</NavLink>
              <NavLink to="/laptop">Permintaan Laptop</NavLink>
              <NavLink to="/blog">Blog Teknis</NavLink>
              <NavLink to="/login" className="btn sm">Masuk Pengelola</NavLink>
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

  const groups: Array<[string, Array<[string, string]>]> = [
    ['Operasional', [
      ['/dashboard', 'Dashboard'],
      ['/tickets', 'Tiket'],
      ...(isAdmin ? [['/admin/laptop', 'Permintaan Laptop'] as [string, string]] : []),
      ['/problems', 'Problem (RCA)'],
      ['/reports', 'Laporan KPI'],
    ]],
    ['Konten', [
      ['/blog', 'Blog Teknis'],
      ...(isAdmin ? [['/admin/kb', 'Kelola Artikel'] as [string, string]] : []),
    ]],
    ...(isAdmin
      ? [
          ['Master Data', [
            ['/admin/laptop-specs', 'Spesifikasi Laptop'],
            ['/admin/catalog', 'Kategori & SLA'],
            ['/admin/assets', 'Aset IT'],
          ]] as [string, Array<[string, string]>],
          ['Administrasi', [
            ['/admin/users', 'Pengguna'],
            ['/admin/security', 'Audit & Blokir'],
            ...(isSuperadmin ? [['/admin/letter-settings', 'Penandatangan Surat'] as [string, string]] : []),
          ]] as [string, Array<[string, string]>],
        ]
      : []),
  ]

  return (
    <div className="shell">
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Navigasi pengelola">
          {groups.map(([title, links]) => (
            <div key={title} className="sidegroup">
              <span>{title}</span>
              {links.map(([to, label]) => <NavLink key={to} to={to} end={to === '/admin/laptop'}>{label}</NavLink>)}
            </div>
          ))}
        </nav>
        <div className="sideuser">
          <Link to="/account"><b>{user.full_name}</b></Link>
          <span>{ROLE_LABELS[user.role]}</span>
          <button className="btn sm ghost" onClick={handleLogout}>Keluar</button>
        </div>
      </aside>
      <main className="content">
        <Outlet />
      </main>
    </div>
  )
}
