import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus, RotateCcw, Search } from 'lucide-react'
import { apiFetch, fmtDate, PRIORITY_LABELS, SLA_LABELS, STATUS_LABELS, TicketList, TYPE_LABELS } from '../api/client'

const NO_FILTER = { q: '', status: '', priority: '', ticket_type: '', reporter_type: '', sla: '', mine: '', suspicious: '' }

export default function TicketsPage() {
  const [params] = useSearchParams()
  const [filter, setFilter] = useState(() => ({ ...NO_FILTER, ...Object.fromEntries(params) }))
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
  const total = Object.values(data?.counts ?? {}).reduce((n, v) => n + v, 0)
  const chips: Array<[string, number, Partial<typeof NO_FILTER>, boolean]> = [
    ['Semua', total, {}, !filter.status && !filter.reporter_type],
    ['Baru', count('open'), { status: 'open' }, filter.status === 'open'],
    ['Ditangani', count('in_progress'), { status: 'in_progress' }, filter.status === 'in_progress'],
    ['Menunggu', count('pending'), { status: 'pending' }, filter.status === 'pending'],
    ['Persetujuan Admin', count('review'), { status: 'review' }, filter.status === 'review'],
    ['Diperbaiki', count('resolved'), { status: 'resolved' }, filter.status === 'resolved'],
    ['Selesai', count('closed'), { status: 'closed' }, filter.status === 'closed'],
    ['Laporan Dosen aktif', data?.lecturer_open ?? 0, { reporter_type: 'dosen' }, filter.reporter_type === 'dosen' && !filter.status],
  ]
  const filtered = Object.entries(filter).some(([, v]) => v)
  const pages = data ? Math.max(1, Math.ceil(data.total / data.per_page)) : 1

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Semua Tiket</h1>
          <p className="muted">Pantau, tugaskan, dan selesaikan laporan layanan IT.</p>
        </div>
        <Link to="/submit" className="btn"><Plus size={18} aria-hidden />Tiket Baru</Link>
      </div>

      <div className="chips" role="group" aria-label="Filter status">
        {chips.map(([label, value, patch, on]) => (
          <button key={label} type="button" className={`chip-btn${on ? ' on' : ''}`} aria-pressed={on} onClick={() => set({ ...NO_FILTER, mine: filter.mine, ...patch })}>
            {label}<b>{value}</b>
          </button>
        ))}
      </div>

      <div className="card filters">
        <label className="search"><Search size={18} aria-hidden /><input type="search" aria-label="Cari" placeholder="Cari nomor, judul, atau pelapor" value={filter.q} onChange={(e) => set({ q: e.target.value })} /></label>
        <select aria-label="Prioritas" value={filter.priority} onChange={(e) => set({ priority: e.target.value })}>
          <option value="">Semua prioritas</option>
          {Object.entries(PRIORITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Jenis laporan" value={filter.ticket_type} onChange={(e) => set({ ticket_type: e.target.value })}>
          <option value="">Semua jenis</option>
          {Object.entries(TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select aria-label="Jenis pelapor" value={filter.reporter_type} onChange={(e) => set({ reporter_type: e.target.value })}>
          <option value="">Semua pelapor</option>
          <option value="dosen">Dosen</option>
          <option value="umum">Umum</option>
        </select>
        <select aria-label="Status SLA" value={filter.sla} onChange={(e) => set({ sla: e.target.value })}>
          <option value="">Semua SLA</option>
          <option value="at_risk">{SLA_LABELS.at_risk}</option>
          <option value="breached">{SLA_LABELS.breached}</option>
        </select>
        <div className="checks">
          <label className="small"><input type="checkbox" checked={!!filter.mine} onChange={(e) => set({ mine: e.target.checked ? 'true' : '' })} /> Tugas saya</label>
          <label className="small"><input type="checkbox" checked={!!filter.suspicious} onChange={(e) => set({ suspicious: e.target.checked ? 'true' : '' })} /> Mencurigakan ({data?.suspicious ?? 0})</label>
          {filtered && <button type="button" className="btn sm ghost" onClick={() => set({ ...NO_FILTER })}><RotateCcw size={15} aria-hidden />Atur ulang</button>}
        </div>
      </div>

      <div className="card">
        {isLoading ? (
          <p className="muted">Memuat tiket...</p>
        ) : (
          <div className="table-wrap">
            <table className="tickets">
              <thead>
                <tr>
                  <th>Nomor</th>
                  <th>Judul</th>
                  <th>Pelapor</th>
                  <th>Prioritas</th>
                  <th>Status</th>
                  <th>SLA</th>
                  <th>Dibuat</th>
                </tr>
              </thead>
              <tbody>
                {data?.rows.length === 0 && <tr><td colSpan={7} className="muted">Tidak ada tiket yang cocok.</td></tr>}
                {data?.rows.map(({ ticket: t, sla }) => (
                  <tr key={t.id}>
                    <td className="mono nowrap"><Link to={`/tickets/${t.ticket_number}`}>{t.ticket_number}</Link></td>
                    <td className="ttl">
                      <Link to={`/tickets/${t.ticket_number}`}><b>{t.title}</b></Link> {t.suspicious && <span className="badge s-spam">Mencurigakan</span>}
                      {t.location && <div className="small muted">{t.location}</div>}
                    </td>
                    <td>{t.requester_name} {t.reporter_type === 'dosen' && <span className="badge">Dosen</span>}</td>
                    <td><span className={`badge p-${t.priority}`}>{PRIORITY_LABELS[t.priority] || t.priority}</span></td>
                    <td><span className={`badge s-${t.status}`}>{STATUS_LABELS[t.status] || t.status}</span></td>
                    <td><span className={`badge sla-${sla}`}>{SLA_LABELS[sla] ?? sla}</span></td>
                    <td className="small nowrap">{fmtDate(t.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
