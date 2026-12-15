import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { apiFetch, fmtDate, Problem, STATUS_LABELS } from '../api/client'

const PROBLEM_STATUS: Record<string, string> = {
  investigating: 'Diinvestigasi',
  known_error: 'Known Error',
  resolved: 'Terselesaikan',
  closed: 'Ditutup',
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
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const { data: detail } = useQuery<Detail>({
    queryKey: ['problem', editing],
    queryFn: () => apiFetch(`/api/problems/${editing}`),
    enabled: editing !== null,
  })

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }))

  const open = (p: Problem | null) => {
    setError('')
    setNotice('')
    setEditing(p?.id ?? null)
    setForm(p ? { title: p.title, status: p.status, root_cause: p.root_cause ?? '', workaround: p.workaround ?? '', permanent_fix: p.permanent_fix ?? '' } : EMPTY)
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setNotice('')
    try {
      await apiFetch(editing === null ? '/api/problems' : `/api/problems/${editing}`, {
        method: editing === null ? 'POST' : 'PATCH',
        body: JSON.stringify(form),
      })
      if (editing === null) setForm(EMPTY)
      setNotice('Problem disimpan.')
      await qc.invalidateQueries({ queryKey: ['problems'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <div>
      <h1>Problem Management &amp; Known Error (RCA)</h1>
      {notice && <div className="alert success" role="status">{notice}</div>}
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="split">
        <div className="card">
          <h2>Daftar Problem</h2>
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
                  <td><span className="badge">{PROBLEM_STATUS[p.status] ?? p.status}</span></td>
                  <td className="small">{fmtDate(p.created_at)}</td>
                  <td><button className="btn sm ghost" onClick={() => open(p)}>Detail / Ubah</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <div className="card">
            <h2>{editing === null ? 'Buat Catatan Problem' : `Ubah ${detail?.problem.problem_number ?? ''}`}</h2>
            <form onSubmit={save}>
              <div className="field"><label htmlFor="problemspage-1">Judul Problem *</label><input id="problemspage-1" type="text" required minLength={5} maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} /></div>
              {editing !== null && (
                <div className="field"><label htmlFor="problemspage-2">Status</label>
                  <select id="problemspage-2" value={form.status} onChange={(e) => set({ status: e.target.value })}>
                    {Object.entries(PROBLEM_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select></div>
              )}
              <div className="field"><label htmlFor="problemspage-3">Root Cause (RCA)</label><textarea id="problemspage-3" value={form.root_cause} onChange={(e) => set({ root_cause: e.target.value })} /></div>
              <div className="field"><label htmlFor="problemspage-4">Workaround (KEDB)</label><textarea id="problemspage-4" value={form.workaround} onChange={(e) => set({ workaround: e.target.value })} /></div>
              {editing !== null && <div className="field"><label htmlFor="problemspage-5">Perbaikan permanen</label><textarea id="problemspage-5" value={form.permanent_fix} onChange={(e) => set({ permanent_fix: e.target.value })} /></div>}
              <div className="row">
                <button className="btn">Simpan Problem</button>
                {editing !== null && <button type="button" className="btn ghost" onClick={() => open(null)}>Batal</button>}
              </div>
            </form>
          </div>
          {editing !== null && detail && (
            <div className="card">
              <h3>Insiden terkait ({detail.incidents.length})</h3>
              {detail.incidents.map((i) => (
                <div key={i.id} className="small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
                  <Link to={`/tickets/${i.ticket_number}`} className="mono">{i.ticket_number}</Link> {i.title}
                  <div className="muted">{STATUS_LABELS[i.status] ?? i.status}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
