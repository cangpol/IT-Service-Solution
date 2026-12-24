import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { AppWindow, Brush, FileText, KeyRound, Palette, Scissors, Send } from 'lucide-react'
import { LucideIcon } from 'lucide-react'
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

const PRODUCTS: Array<[string, string, LucideIcon]> = [['windows', 'Windows', AppWindow], ['office365', 'Microsoft Office 365', FileText], ['adobe', 'Adobe Creative Cloud', Brush], ['canva', 'Canva', Palette], ['capcut', 'CapCut', Scissors], ['other', 'Lainnya', KeyRound]]
const ICONS = Object.fromEntries(PRODUCTS.map(([k, , Icon]) => [k, Icon])) as Record<string, LucideIcon>
const STATUS = { submitted: 'Menunggu keputusan', approved: 'Disetujui', rejected: 'Ditolak', cancelled: 'Dibatalkan' }
const Status = ({ s }: { s: LicenseRequest['status'] }) => <span className={`badge l-${s}`}>{STATUS[s]}</span>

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
        <span className="gate-icon"><KeyRound size={30} aria-hidden /></span>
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
    <div>
      <div className="page-head">
        <div>
          <h1>Permintaan Lisensi</h1>
          <p className="muted">Ajukan lisensi software untuk pekerjaan Anda. Admin Biro TI akan memutuskan dan Anda diberi tahu.</p>
        </div>
      </div>
      <div className="split">
        <form className="card" onSubmit={submit}>
          <div className="card-head"><h2>Ajukan lisensi</h2></div>
          {error && <div className="alert error" role="alert">{error}</div>}
          <fieldset className="grp">
            <legend>Pilih software *</legend>
            <div className="picks" role="radiogroup" aria-label="Software">
              {PRODUCTS.map(([k, v, Icon]) => (
                <label key={k} className={form.product === k ? 'on' : ''}>
                  <input type="radio" name="product" value={k} required checked={form.product === k} onChange={() => setForm({ ...form, product: k })} />
                  <i><Icon size={20} aria-hidden /></i><span>{v}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {form.product === 'other' && (
            <div className="field"><label htmlFor="lic-other">Nama software *</label>
              <input id="lic-other" type="text" required minLength={2} maxLength={80} value={form.product_other} onChange={(e) => setForm({ ...form, product_other: e.target.value })} />
            </div>
          )}
          <div className="field"><label htmlFor="lic-reason">Keperluan *</label>
            <textarea id="lic-reason" required minLength={20} maxLength={2000} rows={5} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
            <div className="small muted">Jelaskan untuk apa lisensi dipakai. Minimal 20 karakter ({form.reason.trim().length}/20).</div>
          </div>
          <button className="btn block" disabled={busy}><Send size={18} aria-hidden />{busy ? 'Mengirim...' : 'Kirim permintaan'}</button>
        </form>
        <section aria-labelledby="lic-mine">
          <h2 id="lic-mine" className="dash-title" style={{ marginTop: 0 }}>Permintaan saya</h2>
          {data.rows.length === 0 && (
            <div className="card empty"><i><KeyRound size={24} aria-hidden /></i><p>Belum ada permintaan. Pilih software di form untuk mengajukan lisensi.</p></div>
          )}
          {data.rows.map((r) => {
            const Icon = ICONS[r.product] ?? KeyRound
            return (
              <div key={r.id} className="card lic">
                <i className="lic-ic"><Icon size={20} aria-hidden /></i>
                <div className="lic-body">
                  <div className="row between"><b>{r.product_name}</b><Status s={r.status} /></div>
                  <div className="small muted">Diajukan {fmtDate(r.created_at)}</div>
                  {r.admin_note && <p className="small pre" style={{ margin: '6px 0 0' }}><b>Catatan Admin:</b> {r.admin_note}</p>}
                  {r.status === 'submitted' && <p style={{ margin: '10px 0 0' }}><button type="button" className="btn sm ghost" onClick={() => cancel(r)}>Batalkan</button></p>}
                </div>
              </div>
            )
          })}
        </section>
      </div>
    </div>
  )
}

export function AdminLicensePage() {
  const qc = useQueryClient()
  const { data } = useQuery<LicenseRequest[]>({ queryKey: ['admin-license'], queryFn: () => apiFetch('/api/admin/license') })
  const [notes, setNotes] = useState<Record<number, string>>({})
  const [error, setError] = useState('')
  const [tab, setTab] = useState<'submitted' | 'approved' | 'rejected' | ''>('submitted')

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

  const n = (st: string) => data?.filter((r) => r.status === st).length ?? 0
  const tabs: Array<['submitted' | 'approved' | 'rejected' | '', string, number | null]> = [
    ['submitted', 'Menunggu keputusan', n('submitted')],
    ['approved', 'Disetujui', n('approved')],
    ['rejected', 'Ditolak', n('rejected')],
    ['', 'Semua', data?.length ?? 0],
  ]
  const rows = (data ?? []).filter((r) => !tab || r.status === tab)

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Permintaan Lisensi</h1>
          <p className="muted">Putuskan permintaan lisensi software dari akun Microsoft kampus.</p>
        </div>
      </div>
      <div className="chips" role="group" aria-label="Filter status">
        {tabs.map(([k, label, count]) => (
          <button key={label} type="button" className={`chip-btn${tab === k ? ' on' : ''}`} aria-pressed={tab === k} onClick={() => setTab(k)}>{label}<b>{count}</b></button>
        ))}
      </div>
      {error && <div className="alert error" role="alert">{error}</div>}
      {rows.length === 0 && (
        <div className="card empty"><i><KeyRound size={24} aria-hidden /></i><p>{tab === 'submitted' ? 'Tidak ada permintaan yang menunggu keputusan.' : 'Tidak ada permintaan.'}</p></div>
      )}
      <div className="grid g2">
        {rows.map((r) => {
          const Icon = ICONS[r.product] ?? KeyRound
          return (
            <div key={r.id} className="card lic">
              <i className="lic-ic"><Icon size={20} aria-hidden /></i>
              <div className="lic-body">
                <div className="row between"><b>{r.product_name}</b><Status s={r.status} /></div>
                <div className="small muted">{r.requester_name} · {ROLE_LABELS[r.requester_role]}</div>
                <div className="small muted">{r.requester_email} · {fmtDate(r.created_at)}</div>
                <p className="pre lic-reason">{r.reason}</p>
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
                  <p className="small muted" style={{ margin: 0 }}>{r.reviewed_by_name && `Diputuskan oleh ${r.reviewed_by_name}. `}{r.admin_note}</p>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
