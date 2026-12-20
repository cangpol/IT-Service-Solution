import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AlarmClock, ArrowRight, CheckCircle2, Inbox, LucideIcon, Plus, Wrench } from 'lucide-react'
import { apiFetch, CountRow, fmtDate, KpiReport, LAPTOP_STATUS_LABELS, ROLE_LABELS, STATUS_LABELS, TicketList, User } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { LicenseRequest, useMyLicenses } from './LicensePages'

const get = <T,>(key: string, path: string) => ({ queryKey: [key, path], queryFn: () => apiFetch<T>(path) })

function Bars({ title, rows, labels }: { title: string; rows: CountRow[]; labels?: Record<string, string> }) {
  const max = Math.max(1, ...rows.map((r) => r.total))
  return (
    <section className="card">
      <h2>{title}</h2>
      {rows.length === 0 && <p className="muted">Belum ada data.</p>}
      {rows.slice(0, 6).map((r) => (
        <div key={r.label} className="hbar">
          <span>{labels?.[r.label] ?? r.label}</span>
          <div><i style={{ width: `${(r.total / max) * 100}%` }} /></div>
          <b>{r.total}</b>
        </div>
      ))}
    </section>
  )
}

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

  return (
    <div>
      <div className="dash-hero">
        <div>
          <span>{new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          <h1>Halo, {user?.full_name}</h1>
          <p>Dashboard {user && ROLE_LABELS[user.role]} · ringkasan layanan IT kampus hari ini.</p>
          <Link to="/submit" className="btn"><Plus size={18} aria-hidden />Tiket baru</Link>
        </div>
        <dl>
          <div><dt>SLA penyelesaian (30 hari)</dt><dd>{kpi?.sla_resolution == null ? '-' : `${kpi.sla_resolution}%`}</dd></div>
          <div><dt>Kepuasan pelapor</dt><dd>{kpi?.csat_avg == null ? '-' : `${kpi.csat_avg}/5`}</dd></div>
        </dl>
      </div>

      <div className="tiles">
        {tiles.map(([label, value, to, tone, Icon]) => (
          <Link key={label} to={to} className={`tile ${tone}`}>
            <i><Icon size={22} aria-hidden /></i>
            <b>{value}</b>
            <span>{label}</span>
          </Link>
        ))}
      </div>

      <div className="split">
        <section className="card">
          <div className="row between"><h2>{isTech ? 'Tugas saya' : 'Tiket terbaru'}</h2><Link to="/tickets" className="btn sm ghost">Semua tiket<ArrowRight size={16} aria-hidden /></Link></div>
          <table>
            <tbody>
              {recent?.rows.length === 0 && <tr><td className="muted">Belum ada tiket.</td></tr>}
              {recent?.rows.slice(0, 7).map(({ ticket: t }) => (
                <tr key={t.id}>
                  <td><Link to={`/tickets/${t.ticket_number}`}>{t.title}</Link><div className="small muted">{t.requester_name} · {fmtDate(t.created_at)}</div>{t.submit_ip && <div className="small muted">{t.device_name ?? 'Perangkat tidak tercatat'} · IP {t.submit_ip}</div>}</td>
                  <td><span className={`badge s-${t.status}`}>{STATUS_LABELS[t.status] ?? t.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section className="card">
          <h2>Perlu tindakan</h2>
          {todo.map(([label, value, to]) => (
            <Link key={label} to={to} className={`todo ${value ? 'on' : ''}`}>
              <span>{label}</span>
              <b>{value}</b>
            </Link>
          ))}
        </section>
      </div>

      {isSuperadmin && (
        <Bars title="Pengguna per peran" labels={ROLE_LABELS} rows={Object.keys(ROLE_LABELS).map((r) => ({ label: r, total: users?.filter((u) => u.role === r).length ?? 0 }))} />
      )}

      <div className="grid g2">
        <Bars title="Tiket per kategori (30 hari)" rows={kpi?.by_category ?? []} />
        <Bars title="Tiket per status (30 hari)" rows={kpi?.by_status ?? []} labels={STATUS_LABELS} />
      </div>
    </div>
  )
}

interface MyTicket { ticket_number: string; title: string; status: string; created_at: string }
interface MyLaptop { id: number; request_number: string; status: string; created_at: string }

/** Dashboard User, Dosen, dan Tendik: hanya data milik sendiri. */
export function RequesterDashboard() {
  const { user, isRequester } = useAuth()
  const { data: tickets } = useQuery(get<MyTicket[]>('my-tickets', '/api/tickets/mine'))
  const { data: laptops } = useQuery({ ...get<MyLaptop[]>('laptop-mine-dash', '/api/laptop/mine'), enabled: isRequester })
  const { data: license } = useMyLicenses()
  const done = tickets?.filter((t) => ['resolved', 'closed'].includes(t.status)).length ?? 0
  const active = tickets?.filter((t) => !['resolved', 'closed', 'spam'].includes(t.status)).length ?? 0

  return (
    <div>
      <div className="dash-hero">
        <div>
          <h1>Halo, {user?.full_name}</h1>
          <p>Dashboard {user && ROLE_LABELS[user.role]} · tiket{isRequester && ' dan permintaan laptop'} Anda.</p>
          <Link to="/submit" className="btn"><Plus size={18} aria-hidden />Tiket baru</Link>
        </div>
      </div>

      <div className="tiles">
        <div className="tile info"><i><Inbox size={22} aria-hidden /></i><b>{active}</b><span>Tiket aktif</span></div>
        <div className="tile good"><i><CheckCircle2 size={22} aria-hidden /></i><b>{done}</b><span>Tiket selesai</span></div>
        {license?.eligible && <Link to="/lisensi" className="tile info"><i><Plus size={22} aria-hidden /></i><b>{license.rows.length}</b><span>Permintaan lisensi</span></Link>}
        {isRequester && <Link to="/laptop" className="tile warn"><i><Wrench size={22} aria-hidden /></i><b>{laptops?.length ?? 0}</b><span>Permintaan laptop</span></Link>}
      </div>

      <section className="card">
        <div className="row between"><h2>Tiket saya</h2><Link to="/track" className="btn sm ghost">Lacak tiket<ArrowRight size={16} aria-hidden /></Link></div>
        <table>
          <tbody>
            {tickets?.length === 0 && <tr><td className="muted">Belum ada tiket.</td></tr>}
            {tickets?.map((t) => (
              <tr key={t.ticket_number}>
                <td>{t.title}<div className="small muted">{t.ticket_number} · {fmtDate(t.created_at)}</div></td>
                <td><span className={`badge s-${t.status}`}>{STATUS_LABELS[t.status] ?? t.status}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {isRequester && (
        <section className="card">
          <div className="row between"><h2>Permintaan laptop saya</h2><Link to="/laptop" className="btn sm ghost">Ajukan / detail<ArrowRight size={16} aria-hidden /></Link></div>
          <table>
            <tbody>
              {laptops?.length === 0 && <tr><td className="muted">Belum ada permintaan.</td></tr>}
              {laptops?.map((r) => (
                <tr key={r.id}>
                  <td>{r.request_number}<div className="small muted">{fmtDate(r.created_at)}</div></td>
                  <td><span className="badge">{LAPTOP_STATUS_LABELS[r.status] ?? r.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  )
}
