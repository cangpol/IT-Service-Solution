import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import Modal from '../components/Modal'
import { apiFetch, fmtDate, Problem } from '../api/client'
import { useAuth } from '../context/AuthContext'

interface Change {
  id: number
  change_number: string
  title: string
  description: string
  change_type: 'standard' | 'normal' | 'emergency'
  risk: 'low' | 'medium' | 'high'
  plan: string
  rollback_plan: string
  scheduled_at?: string | null
  status: 'submitted' | 'approved' | 'rejected' | 'implemented' | 'failed'
  problem_id?: number | null
  requested_by?: number | null
  requester_name: string
  approver_name?: string | null
  decision_note?: string | null
  result_note?: string | null
  created_at: string
}

const TYPES = { standard: 'Standard (rutin, otomatis disetujui)', normal: 'Normal', emergency: 'Emergency (darurat)' }
const RISKS = { low: 'Rendah', medium: 'Sedang', high: 'Tinggi' }
const STATUSES: Record<Change['status'], [string, string]> = {
  submitted: ['Menunggu persetujuan', 's-in_progress'],
  approved: ['Disetujui', 's-open'],
  rejected: ['Ditolak', 's-spam'],
  implemented: ['Berhasil dilaksanakan', 's-resolved'],
  failed: ['Gagal / di-rollback', 's-spam'],
}
const EMPTY = { title: '', description: '', change_type: 'normal', risk: 'medium', plan: '', rollback_plan: '', scheduled_at: '', problem_id: '' }

export default function ChangesPage() {
  const qc = useQueryClient()
  const { user, isAdmin, isSuperadmin } = useAuth()
  const { data: changes } = useQuery<Change[]>({ queryKey: ['changes'], queryFn: () => apiFetch('/api/changes') })
  const { data: problems } = useQuery<Problem[]>({ queryKey: ['problems'], queryFn: () => apiFetch('/api/problems') })
  const [form, setForm] = useState(EMPTY)
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [error, setError] = useState('')
  const [isOpen, setIsOpen] = useState(false)

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }))

  const run = async (path: string, body: unknown) => {
    setError('')
    try {
      await apiFetch(path, { method: 'POST', body: JSON.stringify(body) })
      await qc.invalidateQueries({ queryKey: ['changes'] })
      return true
    } catch (err) {
      setError((err as Error).message)
      return false
    }
  }

  const create = async (e: FormEvent) => {
    e.preventDefault()
    const body = {
      ...form,
      scheduled_at: form.scheduled_at ? new Date(form.scheduled_at).toISOString() : null,
      problem_id: form.problem_id ? Number(form.problem_id) : null,
    }
    if (await run('/api/changes', body)) { setForm(EMPTY); setIsOpen(false) }
  }

  const act = (c: Change, action: string) => run(`/api/changes/${c.id}/action`, { action, note: notes[c.id] ?? '' })

  const area = (id: keyof typeof EMPTY, label: string) => (
    <div className="field">
      <label htmlFor={`change-${id}`}>{label}</label>
      <textarea id={`change-${id}`} required value={form[id]} onChange={(e) => set({ [id]: e.target.value })} />
    </div>
  )

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Change Management</h1>
          <p className="muted">Perubahan pada sistem dan infrastruktur: ajukan, setujui, lalu catat hasilnya.</p>
        </div>
        <button className="btn" onClick={() => { setError(''); setIsOpen(true) }}><Plus size={18} aria-hidden />Ajukan Perubahan</button>
      </div>
      {error && !isOpen && <div className="alert error" role="alert">{error}</div>}
      <div className="grid g2">
          {changes?.length === 0 && <div className="card muted">Belum ada permintaan perubahan.</div>}
          {changes?.map((c) => {
            const canDecide = c.status === 'submitted' && isAdmin && (c.requested_by !== user?.id || isSuperadmin)
            return (
              <div key={c.id} className="card">
                <div className="row between">
                  <span className="mono">{c.change_number}</span>
                  <span className={`badge ${STATUSES[c.status][1]}`}>{STATUSES[c.status][0]}</span>
                </div>
                <h3>{c.title}</h3>
                <div className="small muted">
                  {TYPES[c.change_type]} · Risiko {RISKS[c.risk]} · {c.requester_name}, {fmtDate(c.created_at)}
                  {c.scheduled_at && ` · Jadwal ${fmtDate(c.scheduled_at)}`}
                </div>
                <details>
                  <summary>Uraian, rencana, dan rollback</summary>
                  <p>{c.description}</p>
                  <p><b>Rencana:</b> {c.plan}</p>
                  <p><b>Rollback:</b> {c.rollback_plan}</p>
                  {c.problem_id && <p><b>Problem:</b> {problems?.find((p) => p.id === c.problem_id)?.problem_number ?? c.problem_id}</p>}
                </details>
                {c.approver_name && <div className="small">Diputuskan: {c.approver_name}{c.decision_note && ` — ${c.decision_note}`}</div>}
                {c.result_note && <div className="small">Hasil: {c.result_note}</div>}
                {(canDecide || c.status === 'approved') && (
                  <>
                    <div className="field">
                      <label htmlFor={`note-${c.id}`}>{canDecide ? 'Catatan (wajib bila menolak)' : 'Catatan hasil pelaksanaan *'}</label>
                      <input id={`note-${c.id}`} type="text" value={notes[c.id] ?? ''} onChange={(e) => setNotes((n) => ({ ...n, [c.id]: e.target.value }))} />
                    </div>
                    <div className="row">
                      <button className="btn sm" onClick={() => act(c, canDecide ? 'approve' : 'implemented')}>{canDecide ? 'Setujui' : 'Berhasil'}</button>
                      <button className="btn sm ghost" onClick={() => act(c, canDecide ? 'reject' : 'failed')}>{canDecide ? 'Tolak' : 'Gagal / rollback'}</button>
                    </div>
                  </>
                )}
              </div>
            )
          })}
      </div>
      {isOpen && (
        <Modal wide title="Ajukan Perubahan" onClose={() => setIsOpen(false)}>
          {error && <div className="alert error" role="alert">{error}</div>}
          <form onSubmit={create}>
            <div className="field"><label htmlFor="change-title">Judul *</label><input id="change-title" type="text" required maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} /></div>
            <div className="field"><label htmlFor="change-type">Jenis</label>
              <select id="change-type" value={form.change_type} onChange={(e) => set({ change_type: e.target.value })}>
                {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></div>
            <div className="field"><label htmlFor="change-risk">Risiko</label>
              <select id="change-risk" value={form.risk} onChange={(e) => set({ risk: e.target.value })}>
                {Object.entries(RISKS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></div>
            {area('description', 'Uraian dan alasan *')}
            {area('plan', 'Rencana pelaksanaan *')}
            {area('rollback_plan', 'Rencana rollback *')}
            <div className="field"><label htmlFor="change-when">Jadwal</label><input id="change-when" type="datetime-local" value={form.scheduled_at} onChange={(e) => set({ scheduled_at: e.target.value })} /></div>
            <div className="field"><label htmlFor="change-problem">Problem terkait</label>
              <select id="change-problem" value={form.problem_id} onChange={(e) => set({ problem_id: e.target.value })}>
                <option value="">-</option>
                {problems?.map((p) => <option key={p.id} value={p.id}>{p.problem_number} {p.title}</option>)}
              </select></div>
            <div className="modal-actions"><button type="button" className="btn ghost" onClick={() => setIsOpen(false)}>Batal</button><button className="btn">Ajukan</button></div>
          </form>
        </Modal>
      )}
    </div>
  )
}
