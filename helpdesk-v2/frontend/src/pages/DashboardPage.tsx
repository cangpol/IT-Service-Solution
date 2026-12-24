import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AlarmClock, ArrowRight, BookOpen, CheckCircle2, Inbox, KeyRound, Laptop, LucideIcon, Plus, Search, Send, Ticket, Wrench } from 'lucide-react'
import Announcements from '../components/Announcements'
import { Announcement, apiFetch, SLA_LABELS, fmtDate, KpiReport, LAPTOP_STATUS_LABELS, ROLE_LABELS, STATUS_LABELS, TicketList, User } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { KpiSection } from './ReportsPage'
import { LicenseRequest, useMyLicenses } from './LicensePages'

const get = <T,>(key: string, path: string) => ({ queryKey: [key, path], queryFn: () => apiFetch<T>(path) })

export default function DashboardPage() {
  const { user, isAdmin, isSuperadmin } = useAuth()
  const isTech = !isAdmin
  const { data: list } = useQuery(get<TicketList>('tickets', '/api/tickets'))
  const { data: kpi } = useQuery(get<KpiReport>('kpi', '/api/reports/kpi'))
  const { data: laptop } = useQuery({ ...get<{ counts: Record<string, number> }>('admin-laptop', '/api/admin/laptop?status=open'), enabled: isAdmin })

  const { data: mine } = useQuery({ ...get<TicketList>('tickets-mine', '/api/tickets?mine=true'), enabled: isTech })
  const { data: users } = useQuery({ ...get<User[]>('users', '/api/admin/users'), enabled: isSuperadmin })
  const { data: licenses } = useQuery({ ...get<LicenseRequest[]>('dash', '/api/admin/license'), queryKey: ['admin-license'], enabled: isAdmin })
  const recent = isTech ? mine : list
  const count = (s: string) => list?.counts[s] ?? 0
  const tiles: Array<[string, number, string, string, LucideIcon]> = [
    ['Tiket baru', count('open'), '/tickets?status=open', 'info', Inbox],
    ['Sedang ditangani', count('in_progress') + count('pending'), '/tickets?status=in_progress', 'warn', Wrench],
    ['Lewat tenggat SLA', kpi?.active_breached ?? 0, '/tickets?sla=breached', 'bad', AlarmClock],
    ['Diperbaiki / selesai', count('resolved') + count('closed'), '/tickets?status=resolved', 'good', CheckCircle2],
  ]
  const todo: Array<[string, number, string]> = [
    ...(isAdmin
      ? ([
          ['Perbaikan menunggu persetujuan Anda', count('review'), '/tickets?status=review'],
          ['Permintaan lisensi belum diputuskan', licenses?.filter((l) => l.status === 'submitted').length ?? 0, '/admin/license'],
          ['Permintaan laptop belum diputuskan', (laptop?.counts.submitted ?? 0) + (laptop?.counts.verified ?? 0), '/admin/laptop'],
        ] as Array<[string, number, string]>)
      : ([['Perbaikan menunggu persetujuan Admin', count('review'), '/tickets?status=review']] as Array<[string, number, string]>)),
    ['Laporan Dosen yang masih aktif', list?.lecturer_open ?? 0, '/tickets?reporter_type=dosen'],
    ['Laporan mencurigakan', list?.suspicious ?? 0, '/tickets?suspicious=true'],
  ]

  const hour = Number(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).slice(0, 2))
  const greet = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 19 ? 'Selamat sore' : 'Selamat malam'
  const needAction = todo.reduce((n, [, v]) => n + v, 0)

  return (
    <div className="sd">
      <div className="dash-hero">
        <div>
          <span>{greet} · {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          <h1>{user?.full_name}</h1>
          <p><b className="chip">{user && ROLE_LABELS[user.role]}</b> {needAction > 0 ? `${needAction} hal menunggu tindakan.` : 'Tidak ada yang menunggu tindakan.'}</p>
          <div className="row">
            <Link to="/submit" className="btn"><Plus size={18} aria-hidden />Tiket baru</Link>
            <Link to="/tickets" className="btn ghost-light">Semua tiket<ArrowRight size={16} aria-hidden /></Link>
          </div>
        </div>
        <dl>
          <div><dt>SLA penyelesaian (30 hari)</dt><dd>{kpi?.sla_resolution == null ? '-' : `${kpi.sla_resolution}%`}</dd></div>
          <div><dt>Kepuasan pelapor</dt><dd>{kpi?.csat_avg == null ? '-' : `${kpi.csat_avg}/5`}</dd></div>
        </dl>
      </div>

      <div className="mini">
        {tiles.map(([label, value, to, tone, Icon]) => (
          <Link key={label} to={to}>
            <i className={{ info: 'blue', warn: 'amber', bad: 'red', good: 'green' }[tone]}><Icon size={20} aria-hidden /></i>
            <div><b>{value}</b><span>{label}</span></div>
          </Link>
        ))}
      </div>

      <div className="split">
        <section className="card">
          <div className="card-head"><h2>{isTech ? 'Tugas saya' : 'Tiket terbaru'}</h2><Link to="/tickets" className="btn sm ghost">Semua tiket<ArrowRight size={16} aria-hidden /></Link></div>
          {recent?.rows.length === 0 && <p className="muted">Belum ada tiket.</p>}
          {recent?.rows.slice(0, 6).map(({ ticket: t, sla }) => (
            <div key={t.id} className="trow">
              <div>
                <Link to={`/tickets/${t.ticket_number}`}><b>{t.title}</b></Link>
                <div className="small muted">{t.ticket_number} · {t.requester_name} · {fmtDate(t.created_at)}</div>
                {t.submit_ip && <div className="small muted">{t.device_name ?? 'Perangkat tidak tercatat'} · IP {t.submit_ip}</div>}
              </div>
              <div className="tags">
                <span className={`badge s-${t.status}`}>{STATUS_LABELS[t.status] ?? t.status}</span>
                {(sla === 'breached' || sla === 'at_risk') && <span className={`badge sla-${sla}`}>{SLA_LABELS[sla]}</span>}
                {t.suspicious && <span className="badge s-spam">Mencurigakan</span>}
              </div>
            </div>
          ))}
        </section>
        <section className="card">
          <div className="card-head"><h2>Perlu tindakan</h2></div>
          {todo.map(([label, value, to]) => (
            <Link key={label} to={to} className={`todo ${value ? 'on' : ''}`}>
              <span>{label}</span>
              <b>{value}</b>
            </Link>
          ))}
        </section>
      </div>

      {isSuperadmin && (
        <section className="card">
          <div className="card-head"><h2>Pengguna per peran</h2><Link to="/admin/users" className="btn sm ghost">Kelola<ArrowRight size={16} aria-hidden /></Link></div>
          <div className="roles">
            {Object.keys(ROLE_LABELS).map((r) => (
              <div key={r}><b>{users?.filter((u) => u.role === r).length ?? 0}</b><span>{ROLE_LABELS[r as keyof typeof ROLE_LABELS]}</span></div>
            ))}
          </div>
        </section>
      )}

      <KpiSection />
    </div>
  )
}

interface MyTicket { ticket_number: string; title: string; status: string; created_at: string }
interface MyLaptop { id: number; request_number: string; status: string; created_at: string }

const PROGRESS: Record<string, number> = { open: 15, in_progress: 45, pending: 45, review: 75, resolved: 100, closed: 100 }

function Empty({ icon: Icon, text, to, cta }: { icon: LucideIcon; text: string; to: string; cta: string }) {
  return (
    <div className="empty">
      <i><Icon size={24} aria-hidden /></i>
      <p>{text}</p>
      <Link to={to} className="btn sm">{cta}</Link>
    </div>
  )
}

/** Dashboard User, Dosen, dan Tendik: hanya data milik sendiri. */
export function RequesterDashboard() {
  const { user, isRequester } = useAuth()
  const { data: tickets } = useQuery(get<MyTicket[]>('my-tickets', '/api/tickets/mine'))
  const { data: laptops } = useQuery({ ...get<MyLaptop[]>('laptop-mine-dash', '/api/laptop/mine'), enabled: isRequester })
  const { data: license } = useMyLicenses()
  const { data: home } = useQuery({ ...get<{ announcements: Announcement[] }>('home', '/api/home') })
  const done = tickets?.filter((t) => ['resolved', 'closed'].includes(t.status)).length ?? 0
  const active = tickets?.filter((t) => !['resolved', 'closed', 'spam'].includes(t.status)).length ?? 0
  const pendingLaptop = laptops?.filter((r) => ['submitted', 'verified'].includes(r.status)).length ?? 0
  const pendingLicense = license?.rows.filter((l) => l.status === 'submitted').length ?? 0
  const initials = (user?.full_name ?? '?').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
  const hour = Number(new Date().toLocaleTimeString('id-ID', { hour: '2-digit', hour12: false, timeZone: 'Asia/Jakarta' }).slice(0, 2))
  const greet = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 19 ? 'Selamat sore' : 'Selamat malam'

  type Quick = [string, string, string, LucideIcon, string]
  const quick: Quick[] = [
    ['/submit', 'Buat tiket', 'Laporkan kendala IT di kampus.', Send, 'blue'],
    ['/track', 'Lacak tiket', 'Cek perkembangan dengan nomor tiket.', Search, 'teal'],
    ...(isRequester ? ([['/laptop', 'Permintaan laptop', 'Ajukan laptop kerja dan pantau persetujuannya.', Laptop, 'amber']] as Quick[]) : []),
    ...(license?.eligible ? ([['/lisensi', 'Permintaan lisensi', 'Windows, Office 365, Adobe, Canva, dan lainnya.', KeyRound, 'violet']] as Quick[]) : []),
    ['/blog', 'Blog teknis', 'Panduan mandiri dari Biro TI.', BookOpen, 'green'],
  ]

  return (
    <div className="rd">
      <div className="dash-hero">
        <div className="who">
          <span className="avatar" aria-hidden>{initials}</span>
          <div>
            <span>{greet} · {new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
            <h1>{user?.full_name}</h1>
            <p><b className="chip">{user && ROLE_LABELS[user.role]}</b>{user?.department && <> {user.department}</>}</p>
            <div className="row">
              <Link to="/submit" className="btn"><Plus size={18} aria-hidden />Buat tiket</Link>
              {isRequester && <Link to="/laptop" className="btn ghost-light"><Laptop size={18} aria-hidden />Ajukan laptop</Link>}
            </div>
          </div>
        </div>
      </div>

      <Announcements items={home?.announcements} />

      <div className="mini">
        <Link to="/track"><i className="blue"><Inbox size={20} aria-hidden /></i><div><b>{active}</b><span>Tiket diproses</span></div></Link>
        <div><i className="green"><CheckCircle2 size={20} aria-hidden /></i><div><b>{done}</b><span>Tiket selesai</span></div></div>
        {isRequester && <Link to="/laptop"><i className="amber"><Laptop size={20} aria-hidden /></i><div><b>{pendingLaptop}</b><span>Laptop menunggu keputusan</span></div></Link>}
        {license?.eligible && <Link to="/lisensi"><i className="violet"><KeyRound size={20} aria-hidden /></i><div><b>{pendingLicense}</b><span>Lisensi menunggu</span></div></Link>}
      </div>

      <h2 className="dash-title">Layanan cepat</h2>
      <div className="quick">
        {quick.map(([to, title, text, Icon, tone]) => (
          <Link key={to} to={to}>
            <i className={tone}><Icon size={22} aria-hidden /></i>
            <b>{title}</b>
            <span>{text}</span>
            <ArrowRight size={18} aria-hidden className="go" />
          </Link>
        ))}
      </div>

      <div className="grid g2">
        <section className="card">
          <div className="card-head"><h2>Tiket terbaru saya</h2><Link to="/submit" className="btn sm ghost">Tiket baru<ArrowRight size={16} aria-hidden /></Link></div>
          {tickets?.length === 0 && <Empty icon={Ticket} text="Belum ada tiket. Ada kendala IT? Buat tiket pertama Anda." to="/submit" cta="Buat tiket" />}
          {tickets?.slice(0, 6).map((t) => (
            <div key={t.ticket_number} className="trow">
              <div>
                <b>{t.title}</b>
                <div className="small muted">{t.ticket_number} · {fmtDate(t.created_at)}</div>
                <div className="bar" aria-hidden><i style={{ width: `${PROGRESS[t.status] ?? 0}%` }} /></div>
              </div>
              <span className={`badge s-${t.status}`}>{STATUS_LABELS[t.status] ?? t.status}</span>
            </div>
          ))}
        </section>

        {isRequester && (
          <section className="card">
            <div className="card-head"><h2>Permintaan laptop saya</h2><Link to="/laptop" className="btn sm ghost">Ajukan / detail<ArrowRight size={16} aria-hidden /></Link></div>
            {laptops?.length === 0 && <Empty icon={Laptop} text="Belum ada permintaan laptop." to="/laptop" cta="Ajukan laptop" />}
            {laptops?.slice(0, 6).map((r) => (
              <div key={r.id} className="trow">
                <div><b className="mono">{r.request_number}</b><div className="small muted">{fmtDate(r.created_at)}</div></div>
                <span className={`badge l-${r.status}`}>{LAPTOP_STATUS_LABELS[r.status] ?? r.status}</span>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  )
}
