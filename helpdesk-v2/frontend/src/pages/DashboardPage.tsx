import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { apiFetch, fmtDate, PRIORITY_LABELS, STATUS_LABELS, Ticket } from '../api/client'
import { useAuth } from '../context/AuthContext'

export default function DashboardPage() {
  const { isStaff } = useAuth()
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [ticketType, setTicketType] = useState('')
  const [mine, setMine] = useState(false)

  const qs = new URLSearchParams()
  if (status) qs.set('status', status)
  if (priority) qs.set('priority', priority)
  if (ticketType) qs.set('ticket_type', ticketType)
  if (mine) qs.set('mine', 'true')

  const { data, isLoading } = useQuery<Array<{ ticket: Ticket; sla: string }>>({
    queryKey: ['tickets', status, priority, ticketType, mine],
    queryFn: () => apiFetch(`/api/tickets?${qs.toString()}`),
  })

  return (
    <div>
      <div className="row between" style={{ marginBottom: 14 }}>
        <h1 style={{ margin: 0 }}>{isStaff ? 'Semua Tiket' : 'Tiket Saya'}</h1>
        <Link to="/submit" className="btn">Tiket Baru</Link>
      </div>

      {isStaff && (
        <div className="card row">
          <select style={{ width: 'auto' }} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua status</option>
            {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select style={{ width: 'auto' }} value={priority} onChange={(e) => setPriority(e.target.value)}>
            <option value="">Semua prioritas</option>
            {Object.entries(PRIORITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select style={{ width: 'auto' }} value={ticketType} onChange={(e) => setTicketType(e.target.value)}>
            <option value="">Semua jenis</option>
            <option value="incident">Insiden / Gangguan</option>
            <option value="service_request">Permintaan Layanan</option>
          </select>
          <label className="small"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Tugas saya</label>
        </div>
      )}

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
              {(!data || data.length === 0) && (
                <tr><td colSpan={7} className="muted">Belum ada tiket.</td></tr>
              )}
              {data?.map(({ ticket: t, sla }) => (
                <tr key={t.id}>
                  <td className="mono"><Link to={`/tickets/${t.ticket_number}`}>{t.ticket_number}</Link></td>
                  <td>{t.title}</td>
                  {isStaff && <td>{t.requester_name}</td>}
                  <td><span className="badge">{PRIORITY_LABELS[t.priority] || t.priority}</span></td>
                  <td><span className={`badge s-${t.status}`}>{STATUS_LABELS[t.status] || t.status}</span></td>
                  {isStaff && <td><span className="badge">{sla}</span></td>}
                  <td className="small">{fmtDate(t.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
