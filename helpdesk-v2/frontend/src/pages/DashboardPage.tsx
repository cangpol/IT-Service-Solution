import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AlarmClock, ArrowRight, CheckCircle2, Inbox, LucideIcon, Plus, Wrench } from 'lucide-react'
import { apiFetch, CountRow, fmtDate, KpiReport, STATUS_LABELS, TicketList } from '../api/client'
import { useAuth } from '../context/AuthContext'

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
  const { user, isAdmin } = useAuth()
  const { data: list } = useQuery(get<TicketList>('tickets', '/api/tickets'))
  const { data: kpi } = useQuery(get<KpiReport>('kpi', '/api/reports/kpi'))
  const { data: laptop } = useQuery({ ...get<{ counts: Record<string, number> }>('admin-laptop', '/api/admin/laptop?status=open'), enabled: isAdmin })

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
          <p>Berikut ringkasan layanan IT kampus hari ini.</p>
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
          <div className="row between"><h2>Tiket terbaru</h2><Link to="/tickets" className="btn sm ghost">Semua tiket<ArrowRight size={16} aria-hidden /></Link></div>
          <table>
            <tbody>
              {list?.rows.length === 0 && <tr><td className="muted">Belum ada tiket.</td></tr>}
              {list?.rows.slice(0, 7).map(({ ticket: t }) => (
                <tr key={t.id}>
                  <td><Link to={`/tickets/${t.ticket_number}`}>{t.title}</Link><div className="small muted">{t.requester_name} · {fmtDate(t.created_at)}</div></td>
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

      <div className="grid g2">
        <Bars title="Tiket per kategori (30 hari)" rows={kpi?.by_category ?? []} />
        <Bars title="Tiket per status (30 hari)" rows={kpi?.by_status ?? []} labels={STATUS_LABELS} />
      </div>
    </div>
  )
}
