import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BookOpen, Bug, GitPullRequestArrow, FilePenLine, Laptop, LayoutDashboard, LogOut, LucideIcon,
  KeyRound, Menu, MonitorCog, PenTool, Search, Send, UserCog, X, ShieldCheck, SlidersHorizontal, Tags, Ticket, Users,
} from 'lucide-react'
import { ROLE_LABELS } from '../api/client'
import { useMyLicenses } from '../pages/LicensePages'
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

/** Semua akun yang sudah masuk memakai sidebar; pengunjung memakai header publik. */
export default function Layout() {
  const { user, isStaff, isRequester, isAdmin, isSuperadmin, logout } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  useEffect(() => setMenuOpen(false), [pathname])
  // Permintaan laptop hanya ditampilkan kepada akun Dosen dan Tendik.
  const showLaptop = isRequester
  const showLicense = !!useMyLicenses().data?.eligible && !!user

  const handleLogout = async () => {
    try {
      await logout()
    } finally {
      navigate('/')
    }
  }

  // Beranda untuk semua akun, dan halaman layanan publik untuk pengelola, memakai header publik; sidebar hanya di area dashboard/kelola.
  const publicView = !user || pathname === '/' || (isStaff && /^\/(submit|track|laptop|lisensi|verifikasi)(\/|$)/.test(pathname))
  if (publicView) {
    return (
      <>
        <a href="#konten" className="skip">Lompat ke konten</a>
        <div className="topstrip">
          <div className="wrap">
            <span><ShieldCheck size={14} aria-hidden />Layanan resmi Biro Teknologi Informasi</span>
            <span>Universitas Pignatelli Triputra</span>
          </div>
        </div>
        <header className="header">
          <div className="wrap">
            <Brand />
            <nav className="nav" aria-label="Navigasi utama">
              <NavLink to="/" end>Beranda</NavLink>
              <NavLink to="/track">Lacak Tiket</NavLink>
              {showLaptop && <NavLink to="/laptop">Permintaan Laptop</NavLink>}
              {showLicense && <NavLink to="/lisensi">Lisensi</NavLink>}
              <NavLink to="/blog">Blog Teknis</NavLink>
              {user ? (
                <>
                  <NavLink to="/dashboard">Dashboard</NavLink>
                  <NavLink to="/account">Akun</NavLink>
                  <button className="btn sm ghost" onClick={handleLogout}><LogOut size={16} aria-hidden />Keluar</button>
                </>
              ) : (
                <NavLink to="/login" className="btn sm ghost">Masuk</NavLink>
              )}
              <Link to="/submit" className="btn sm"><Send size={16} aria-hidden />Buat Tiket</Link>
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
                <Link to="/" className="footer-brand">
                  <span><img src="/logo.png" alt="" width="40" height="40" /></span>
                  <div>IT Helpdesk<small>Universitas Pignatelli Triputra</small></div>
                </Link>
                <p>Layanan bantuan teknologi informasi bagi sivitas akademika UPITRA, dikelola oleh Biro Teknologi Informasi.</p>
              </div>
              <nav aria-label="Layanan">
                <b>Layanan</b>
                <Link to="/submit">Buat tiket</Link>
                <Link to="/track">Lacak tiket</Link>
                {showLaptop && <Link to="/laptop">Permintaan laptop</Link>}
                {showLicense && <Link to="/lisensi">Permintaan lisensi</Link>}
              </nav>
              <nav aria-label="Informasi">
                <b>Informasi</b>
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

  const requesterGroups: Array<[string, Item[]]> = [
    ['Layanan', [
      ['/dashboard', 'Dashboard', LayoutDashboard],
      ['/submit', 'Buat Tiket', Send],
      ['/track', 'Lacak Tiket', Search],
      ...(showLaptop ? [['/laptop', 'Permintaan Laptop', Laptop] as Item] : []),
      ...(showLicense ? [['/lisensi', 'Permintaan Lisensi', KeyRound] as Item] : []),
    ]],
    ['Informasi', [['/blog', 'Blog Teknis', BookOpen]]],
    ['Akun', [['/account', 'Pengaturan Akun', UserCog]]],
  ]

  const groups: Array<[string, Item[]]> = !isStaff ? requesterGroups : [
    ['Operasional', [
      ['/dashboard', 'Dashboard', LayoutDashboard],
      ['/tickets', 'Tiket', Ticket],
      ...(isAdmin ? [['/admin/laptop', 'Permintaan Laptop', Laptop] as Item, ['/admin/license', 'Permintaan Lisensi', KeyRound] as Item] : []),
      ['/problems', 'Problem (RCA)', Bug],
      ['/changes', 'Change Management', GitPullRequestArrow],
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
      <aside className={`sidebar${menuOpen ? ' open' : ''}`}>
        <div className="sidetop">
          <Brand />
          <button type="button" className="sidetoggle" aria-expanded={menuOpen} aria-label={menuOpen ? 'Tutup menu' : 'Buka menu'} onClick={() => setMenuOpen(!menuOpen)}>
            {menuOpen ? <X size={22} aria-hidden /> : <Menu size={22} aria-hidden />}
          </button>
        </div>
        <nav aria-label={isStaff ? 'Navigasi pengelola' : 'Navigasi layanan'}>
          {groups.map(([title, links]) => (
            <div key={title} className="sidegroup">
              <span>{title}</span>
              {links.map(([to, label, Icon]) => (
                <NavLink key={to} to={to} end={to === '/admin/laptop' || to === '/laptop'}><Icon size={18} aria-hidden />{label}</NavLink>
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
