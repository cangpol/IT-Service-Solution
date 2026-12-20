import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { apiFetch, fmtDate, Role, ROLE_LABELS } from '../api/client'
import { confirmDialog } from '../dialog'
import { useAuth } from '../context/AuthContext'

export interface LicenseRequest {
  id: number
  product: string
  product_name: string
  reason: string
  status: 'submitted' | 'approved' | 'rejected' | 'cancelled'
  admin_note?: string | null
  created_at: string
  requester_name: string
  requester_email: string
  requester_role: Role
  reviewed_by_name?: string | null
}

const PRODUCTS = [['windows', 'Windows'], ['office365', 'Microsoft Office 365'], ['adobe', 'Adobe Creative Cloud'], ['canva', 'Canva'], ['capcut', 'CapCut'], ['other', 'Lainnya']]
const STATUS = { submitted: 'Menunggu keputusan', approved: 'Disetujui', rejected: 'Ditolak', cancelled: 'Dibatalkan' }

/** Permintaan milik sendiri dan apakah akun boleh mengajukan (pernah masuk dengan Microsoft). */
export function useMyLicenses() {
  const { user, isStaff } = useAuth()
  return useQuery<{ eligible: boolean; rows: LicenseRequest[] }>({
    queryKey: ['license-mine', user?.id],
    queryFn: () => apiFetch('/api/license/mine'),
    enabled: !!user && !isStaff,
  })
}

export function LicensePage() {
  const { user, isAdmin } = useAuth()
  const qc = useQueryClient()
  const { data, isLoading } = useMyLicenses()
  const [form, setForm] = useState({ product: '', product_other: '', reason: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (isLoading) return <p className="muted">Memuat...</p>
  if (!data?.eligible) {
    return (
      <div className="card gate">
        <h1>Permintaan Lisensi</h1>
        <p>Layanan ini khusus pengguna yang masuk dengan akun Microsoft kampus.</p>
        {isAdmin ? <Link to="/admin/license" className="btn block">Kelola permintaan lisensi</Link>
          : !user ? <Link to="/login" className="btn block">Masuk</Link>
          : <p className="gate-note">Keluar, lalu masuk lagi lewat tombol "Masuk dengan Microsoft".</p>}
      </div>
    )
  }

  const send = async (path: string, body: object) => {
    setError('')
    setBusy(true)
    try {
      await apiFetch(path, { method: 'POST', body: JSON.stringify(body) })
      await qc.invalidateQueries({ queryKey: ['license-mine'] })
      return true
    } catch (err) {
      setError((err as Error).message)
      return false
    } finally {
      setBusy(false)
    }
  }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (await send('/api/license', form)) setForm({ product: '', product_other: '', reason: '' })
  }
  const cancel = async (r: LicenseRequest) => {
    if (await confirmDialog('Batalkan permintaan?', `Permintaan lisensi ${r.product_name} akan dibatalkan.`, 'Ya, batalkan', true)) await send(`/api/license/${r.id}/cancel`, {})
  }

  return (
    <div className="split">
      <form className="card" onSubmit={submit}>
        <h1>Permintaan Lisensi</h1>
        {error && <div className="alert error" role="alert">{error}</div>}
        <div className="field"><label htmlFor="lic-product">Software *</label>
          <select id="lic-product" required value={form.product} onChange={(e) => setForm({ ...form, product: e.target.value })}>
            <option value="">Pilih software...</option>
            {PRODUCTS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {form.product === 'other' && (
          <div className="field"><label htmlFor="lic-other">Nama software *</label>
            <input id="lic-other" type="text" required minLength={2} maxLength={80} value={form.product_other} onChange={(e) => setForm({ ...form, product_other: e.target.value })} />
          </div>
        )}
        <div className="field"><label htmlFor="lic-reason">Keperluan * (minimal 20 karakter)</label>
          <textarea id="lic-reason" required minLength={20} maxLength={2000} rows={4} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
        </div>
        <button className="btn" disabled={busy}>Kirim permintaan</button>
      </form>
      <section className="card">
        <h2>Permintaan saya</h2>
        {data.rows.length === 0 && <p className="muted">Belum ada permintaan.</p>}
        {data.rows.map((r) => (
          <div key={r.id} className="todo">
            <span><b>{r.product_name}</b><br /><small className="muted">{fmtDate(r.created_at)}{r.admin_note && ` · ${r.admin_note}`}</small></span>
            <span className="row">
              <span className="badge">{STATUS[r.status]}</span>
              {r.status === 'submitted' && <button type="button" className="btn sm ghost" onClick={() => cancel(r)}>Batalkan</button>}
            </span>
          </div>
        ))}
      </section>
    </div>
  )
}

export function AdminLicensePage() {
  const qc = useQueryClient()
  const { data } = useQuery<LicenseRequest[]>({ queryKey: ['admin-license'], queryFn: () => apiFetch('/api/admin/license') })
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [error, setError] = useState('')

  const review = async (r: LicenseRequest, action: 'approve' | 'reject') => {
    setError('')
    const yes = action === 'approve'
    if (!(await confirmDialog(yes ? 'Setujui lisensi?' : 'Tolak permintaan?', `${r.product_name} untuk ${r.requester_name}. Pemohon diberi tahu.`, yes ? 'Ya, setujui' : 'Ya, tolak', !yes))) return
    try {
      await apiFetch(`/api/admin/license/${r.id}/review`, { method: 'POST', body: JSON.stringify({ action, note: notes[r.id] ?? '' }) })
      await qc.invalidateQueries({ queryKey: ['admin-license'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <div>
      <h1>Permintaan Lisensi</h1>
      {error && <div className="alert error" role="alert">{error}</div>}
      {data?.length === 0 && <p className="muted">Belum ada permintaan.</p>}
      {data?.map((r) => (
        <div key={r.id} className="card">
          <div className="row between"><h2>{r.product_name}</h2><span className="badge">{STATUS[r.status]}</span></div>
          <p className="small muted">{r.requester_name} · {r.requester_email} · {ROLE_LABELS[r.requester_role]} · {fmtDate(r.created_at)}</p>
          <p className="pre">{r.reason}</p>
          {r.status === 'submitted' ? (
            <>
              <div className="field"><label htmlFor={`note-${r.id}`}>Catatan (wajib bila ditolak)</label>
                <input id={`note-${r.id}`} type="text" maxLength={1000} value={notes[r.id] ?? ''} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} />
              </div>
              <div className="row">
                <button className="btn sm" onClick={() => review(r, 'approve')}>Setujui</button>
                <button className="btn sm ghost" onClick={() => review(r, 'reject')}>Tolak</button>
              </div>
            </>
          ) : (
            <p className="small muted">{r.reviewed_by_name && `Diputuskan oleh ${r.reviewed_by_name}. `}{r.admin_note}</p>
          )}
        </div>
      ))}
    </div>
  )
}
