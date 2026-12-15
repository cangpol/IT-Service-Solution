import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { apiFetch, fmtDate, PRIORITY_LABELS, SLA_LABELS, STATUS_LABELS, TicketList, TYPE_LABELS } from '../api/client'
import { useAuth } from '../context/AuthContext'

const NO_FILTER = { q: '', status: '', priority: '', ticket_type: '', reporter_type: '', sla: '', mine: '', suspicious: '' }

export default function DashboardPage() {
  const { isStaff, isLecturer } = useAuth()
  const [filter, setFilter] = useState(NO_FILTER)
  const [page, setPage] = useState(1)

  // Setiap perubahan filter kembali ke halaman pertama.
  const set = (patch: Partial<typeof NO_FILTER>) => {
    setFilter((f) => ({ ...f, ...patch }))
    setPage(1)
  }

  const qs = new URLSearchParams(Object.entries(filter).filter(([, v]) => v))
  qs.set('page', String(page))

  const { data, isLoading } = useQuery<TicketList>({
    queryKey: ['tickets', qs.toString()],
    queryFn: () => apiFetch(`/api/tickets?${qs}`),
    placeholderData: keepPreviousData,
  })

  const count = (s: string) => data?.counts[s] ?? 0
  const stats: Array<[string, number, Partial<typeof NO_FILTER>]> = [
    ...(isStaff ? [['Laporan Dosen aktif', data?.lecturer_open ?? 0, { reporter_type: 'dosen' }] as [string, number, Partial<typeof NO_FILTER>]] : []),
    [STATUS_LABELS.open, count('open'), { status: 'open' }],
    [STATUS_LABELS.in_progress, count('in_progress'), { status: 'in_progress' }],
    [STATUS_LABELS.pending, count('pending'), { status: 'pending' }],
    [STATUS_LABELS.resolved, count('resolved'), { status: 'resolved' }],
    [STATUS_LABELS.closed, count('closed'), { status: 'closed' }],
  ]
  const pages = data ? Math.max(1, Math.ceil(data.total / data.per_page)) : 1
  const title = isStaff ? 'Semua Tiket' : isLecturer ? 'Portal Dosen & Tendik' : 'Portal Mahasiswa'

  return (
    <div>
      <div className="row between" style={{ marginBottom: 14 }}>
        <h1 style={{ margin: 0 }}>{title}</h1>
        <Link to="/submit" className="btn">{isStaff ? 'Tiket Baru' : 'Lapor Kendala'}</Link>
      </div>

      <div className="grid g3" style={{ marginBottom: 16 }}>
        {stats.map(([label, value, patch]) => (
          <button key={label} className="stat stat-btn" onClick={() => set({ ...NO_FILTER, ...patch })}>
            <b>{value}</b>
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="card row">
        <input type="search" aria-label="Cari" placeholder="Cari nomor / judul / pelapor" value={filter.q} onChange={(e) => set({ q: e.target.value })} style={{ flex: 1, minWidth: 200 }} />
        <select aria-label="Status" style={{ width: 'auto' }} value={filter.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">Semua status</option>
          {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Prioritas" style={{ width: 'auto' }} value={filter.priority} onChange={(e) => set({ priority: e.target.value })}>
          <option value="">Semua prioritas</option>
          {Object.entries(PRIORITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Jenis laporan" style={{ width: 'auto' }} value={filter.ticket_type} onChange={(e) => set({ ticket_type: e.target.value })}>
          <option value="">Semua jenis</option>
          {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        {isStaff && (
          <>
            <select aria-label="Jenis pelapor" style={{ width: 'auto' }} value={filter.reporter_type} onChange={(e) => set({ reporter_type: e.target.value })}>
              <option value="">Semua pelapor</option>
              <option value="dosen">Dosen</option>
              <option value="umum">Umum</option>
            </select>
            <select aria-label="Status SLA" style={{ width: 'auto' }} value={filter.sla} onChange={(e) => set({ sla: e.target.value })}>
              <option value="">Semua SLA</option>
              <option value="at_risk">{SLA_LABELS.at_risk}</option>
              <option value="breached">{SLA_LABELS.breached}</option>
            </select>
            <label className="small"><input type="checkbox" checked={!!filter.mine} onChange={(e) => set({ mine: e.target.checked ? 'true' : '' })} /> Tugas saya</label>
            <label className="small"><input type="checkbox" checked={!!filter.suspicious} onChange={(e) => set({ suspicious: e.target.checked ? 'true' : '' })} /> Mencurigakan ({data?.suspicious ?? 0})</label>
          </>
        )}
      </div>

      <div className="card">
        {isLoading ? (
          <p className="muted">Memuat tiket...</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Nomor</th>
                <th>Judul</th>
                {isStaff && <th>Pelapor</th>}
                <th>Prioritas</th>
                <th>Status</th>
                {isStaff && <th>SLA</th>}
                <th>Dibuat</th>
              </tr>
            </thead>
            <tbody>
              {data?.rows.length === 0 && <tr><td colSpan={7} className="muted">Tidak ada tiket yang cocok.</td></tr>}
              {data?.rows.map(({ ticket: t, sla }) => (
                <tr key={t.id}>
                  <td className="mono"><Link to={`/tickets/${t.ticket_number}`}>{t.ticket_number}</Link></td>
                  <td>{t.title} {t.suspicious && <span className="badge s-spam">Mencurigakan</span>}</td>
                  {isStaff && <td>{t.requester_name} {t.reporter_type === 'dosen' && <span className="badge">Dosen</span>}</td>}
                  <td><span className="badge">{PRIORITY_LABELS[t.priority] || t.priority}</span></td>
                  <td><span className={`badge s-${t.status}`}>{STATUS_LABELS[t.status] || t.status}</span></td>
                  {isStaff && <td><span className="badge">{SLA_LABELS[sla] ?? sla}</span></td>}
                  <td className="small">{fmtDate(t.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="row between" style={{ marginTop: 12 }}>
          <span className="small muted">{data?.total ?? 0} tiket · halaman {page} dari {pages}</span>
          <div className="row">
            <button className="btn sm ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Sebelumnya</button>
            <button className="btn sm ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Berikutnya</button>
          </div>
        </div>
      </div>
    </div>
  )
}
