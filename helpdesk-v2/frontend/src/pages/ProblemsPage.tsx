import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Plus } from 'lucide-react'
import Modal from '../components/Modal'
import { apiFetch, fmtDate, Problem, STATUS_LABELS } from '../api/client'

const PROBLEM_STATUS: Record<string, [string, string]> = {
  investigating: ['Diinvestigasi', 's-in_progress'],
  known_error: ['Known Error', 's-pending'],
  resolved: ['Terselesaikan', 's-resolved'],
  closed: ['Ditutup', 's-closed'],
}

const EMPTY = { title: '', status: 'investigating', root_cause: '', workaround: '', permanent_fix: '' }

interface Detail {
  problem: Problem
  incidents: Array<{ id: number; ticket_number: string; title: string; status: string }>
}

export default function ProblemsPage() {
  const qc = useQueryClient()
  const { data: problems } = useQuery<Problem[]>({ queryKey: ['problems'], queryFn: () => apiFetch('/api/problems') })
  const [editing, setEditing] = useState<number | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')

  const { data: detail } = useQuery<Detail>({
    queryKey: ['problem', editing],
    queryFn: () => apiFetch(`/api/problems/${editing}`),
    enabled: editing !== null,
  })

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }))

  const open = (p: Problem | null) => {
    setError('')
    setEditing(p?.id ?? null)
    setForm(p ? { title: p.title, status: p.status, root_cause: p.root_cause ?? '', workaround: p.workaround ?? '', permanent_fix: p.permanent_fix ?? '' } : EMPTY)
    setIsOpen(true)
  }
  const close = () => { setIsOpen(false); setEditing(null); setForm(EMPTY); setError('') }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await apiFetch(editing === null ? '/api/problems' : `/api/problems/${editing}`, {
        method: editing === null ? 'POST' : 'PATCH',
        body: JSON.stringify(form),
      })
      close()
      await qc.invalidateQueries({ queryKey: ['problems'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Problem Management &amp; Known Error</h1>
          <p className="muted">Catatan akar masalah (RCA) dan solusi sementara untuk gangguan yang berulang.</p>
        </div>
        <button className="btn" onClick={() => open(null)}><Plus size={18} aria-hidden />Catat Problem</button>
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Nomor</th><th>Judul</th><th>Status</th><th>Dibuat</th><th>Aksi</th></tr></thead>
          <tbody>
            {problems?.length === 0 && <tr><td colSpan={5} className="muted">Belum ada catatan Problem.</td></tr>}
            {problems?.map((p) => (
              <tr key={p.id}>
                <td className="mono">{p.problem_number}</td>
                <td>
                  <b>{p.title}</b>
                  {p.workaround && <div className="small muted">Workaround: {p.workaround}</div>}
                </td>
                <td><span className={`badge ${PROBLEM_STATUS[p.status]?.[1] ?? ''}`}>{PROBLEM_STATUS[p.status]?.[0] ?? p.status}</span></td>
                <td className="small">{fmtDate(p.created_at)}</td>
                <td><div className="actions"><button className="btn sm ghost" onClick={() => open(p)}>Detail / Ubah</button></div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {isOpen && (
        <Modal wide title={editing === null ? 'Catat Problem Baru' : `Ubah ${detail?.problem.problem_number ?? ''}`} onClose={close}>
          <form onSubmit={save}>
            {error && <div className="alert error" role="alert">{error}</div>}
            <div className="field"><label htmlFor="problemspage-1">Judul Problem *</label><input id="problemspage-1" type="text" required minLength={5} maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} /></div>
            {editing !== null && (
              <div className="field"><label htmlFor="problemspage-2">Status</label>
                <select id="problemspage-2" value={form.status} onChange={(e) => set({ status: e.target.value })}>
                  {Object.entries(PROBLEM_STATUS).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}
                </select></div>
            )}
            <div className="field"><label htmlFor="problemspage-3">Root Cause (RCA)</label><textarea id="problemspage-3" value={form.root_cause} onChange={(e) => set({ root_cause: e.target.value })} /></div>
            <div className="field"><label htmlFor="problemspage-4">Workaround (KEDB)</label><textarea id="problemspage-4" value={form.workaround} onChange={(e) => set({ workaround: e.target.value })} /></div>
            {editing !== null && <div className="field"><label htmlFor="problemspage-5">Perbaikan permanen</label><textarea id="problemspage-5" value={form.permanent_fix} onChange={(e) => set({ permanent_fix: e.target.value })} /></div>}
            {editing !== null && detail && (
              <div className="field">
                <label>Insiden terkait ({detail.incidents.length})</label>
                {detail.incidents.length === 0 && <p className="small muted">Belum ada tiket yang ditautkan.</p>}
                {detail.incidents.map((i) => (
                  <div key={i.id} className="list-row small">
                    <span><Link to={`/tickets/${i.ticket_number}`} className="mono">{i.ticket_number}</Link> {i.title}</span>
                    <span className="muted">{STATUS_LABELS[i.status] ?? i.status}</span>
                  </div>
                ))}
              </div>
            )}
            <div className="modal-actions">
              <button type="button" className="btn ghost" onClick={close}>Batal</button>
              <button className="btn">Simpan Problem</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
