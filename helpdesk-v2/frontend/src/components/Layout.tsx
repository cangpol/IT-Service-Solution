import { useEffect } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen, Bug, GitPullRequestArrow, ChartColumn, FilePenLine, Laptop, LayoutDashboard, LogOut, LucideIcon,
  MonitorCog, PenTool, ShieldCheck, SlidersHorizontal, Tags, Ticket, Users,
} from 'lucide-react'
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

type Item = [string, string, LucideIcon]

/** Pengelola memakai sidebar; pengunjung memakai header publik. */
export default function Layout() {
  const { user, isStaff, isAdmin, isSuperadmin, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()

  // Judul tab mengikuti judul halaman (WCAG 2.4.2).
  useEffect(() => {
    const timer = setTimeout(() => {
      const h1 = document.querySelector('main h1')?.textContent
      document.title = h1 ? `${h1} — IT Helpdesk UPITRA` : 'IT Helpdesk UPITRA'
    }, 300)
    return () => clearTimeout(timer)
  }, [pathname])

  const handleLogout = async () => {
    await logout()
    navigate('/')
  }

  if (!user || !isStaff) {
    return (
      <>
        <a href="#konten" className="skip">Lompat ke konten</a>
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
              {user ? (
                <>
                  <NavLink to="/account">Akun</NavLink>
                  <button className="btn sm ghost" onClick={handleLogout}><LogOut size={16} aria-hidden />Keluar</button>
                </>
              ) : (
                <NavLink to="/login" className="btn sm">Masuk</NavLink>
              )}
            </nav>
          </div>
        </header>
        <main id="konten">
          <div className="wrap">
            <Outlet />
          </div>
        </main>
        <footer className="footer">
          <div className="wrap">
            <div className="footer-grid">
              <div>
                <b>IT Helpdesk UPITRA</b>
                <p>Layanan bantuan teknologi informasi Universitas Pignatelli Triputra, dikelola oleh Biro Teknologi Informasi.</p>
              </div>
              <nav aria-label="Layanan">
                <b>Layanan</b>
                <Link to="/submit">Buat tiket</Link>
                <Link to="/track">Lacak tiket</Link>
                <Link to="/laptop">Permintaan laptop</Link>
              </nav>
              <nav aria-label="Bantuan">
                <b>Bantuan</b>
                <Link to="/blog">Blog teknis</Link>
                <Link to={user ? '/account' : '/login'}>{user ? 'Akun saya' : 'Masuk'}</Link>
              </nav>
            </div>
            <div className="footer-bottom">© {new Date().getFullYear()} Universitas Pignatelli Triputra</div>
          </div>
        </footer>
      </>
    )
  }

  const groups: Array<[string, Item[]]> = [
    ['Operasional', [
      ['/dashboard', 'Dashboard', LayoutDashboard],
      ['/tickets', 'Tiket', Ticket],
      ...(isAdmin ? [['/admin/laptop', 'Permintaan Laptop', Laptop] as Item] : []),
      ['/problems', 'Problem (RCA)', Bug],
      ['/changes', 'Change Management', GitPullRequestArrow],
      ['/reports', 'Laporan KPI', ChartColumn],
    ]],
    ['Konten', [
      ['/blog', 'Blog Teknis', BookOpen],
      ...(isAdmin ? [['/admin/kb', 'Kelola Blog', FilePenLine] as Item] : []),
    ]],
    ...(isAdmin
      ? [
          ['Master Data', [
            ['/admin/laptop-specs', 'Spesifikasi Laptop', SlidersHorizontal],
            ['/admin/catalog', 'Kategori & SLA', Tags],
            ['/admin/assets', 'Aset IT', MonitorCog],
          ]] as [string, Item[]],
          ['Administrasi', [
            ['/admin/users', 'Pengguna', Users],
            ['/admin/security', 'Audit & Blokir', ShieldCheck],
            ...(isSuperadmin ? [['/admin/letter-settings', 'Penandatangan Surat', PenTool] as Item] : []),
          ]] as [string, Item[]],
        ]
      : []),
  ]

  return (
    <div className="shell">
      <a href="#konten" className="skip">Lompat ke konten</a>
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Navigasi pengelola">
          {groups.map(([title, links]) => (
            <div key={title} className="sidegroup">
              <span>{title}</span>
              {links.map(([to, label, Icon]) => (
                <NavLink key={to} to={to} end={to === '/admin/laptop'}><Icon size={18} aria-hidden />{label}</NavLink>
              ))}
            </div>
          ))}
        </nav>
        <div className="sideuser">
          <Link to="/account"><b>{user.full_name}</b></Link>
          <span>{ROLE_LABELS[user.role]}</span>
          <button className="btn sm ghost" onClick={handleLogout}><LogOut size={16} aria-hidden />Keluar</button>
        </div>
      </aside>
      <main id="konten" className="content">
        <Outlet />
      </main>
    </div>
  )
}
