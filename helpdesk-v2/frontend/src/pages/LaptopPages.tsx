import { FormEvent, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  apiFetch,
  apiUpload,
  fmtDate,
  LAPTOP_STATUS_LABELS,
  labelOf,
  LaptopMeta,
  LaptopRequest,
} from '../api/client'
import { useAuth } from '../context/AuthContext'

function useMeta() {
  return useQuery<LaptopMeta>({ queryKey: ['laptop-meta'], queryFn: () => apiFetch('/api/laptop/meta'), staleTime: Infinity })
}

function StatusBadge({ status }: { status: string }) {
  return <span className={`badge l-${status}`}>{LAPTOP_STATUS_LABELS[status] ?? status}</span>
}

function rupiah(n?: number | null) {
  return n == null ? '-' : 'Rp ' + n.toLocaleString('id-ID')
}

function tanggal(d?: string | null) {
  if (!d) return '-'
  return new Date(d).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

/** Rincian pemohon + spesifikasi; dipakai halaman pemohon dan Admin. */
function RequestDetail({ r, meta, showSpec }: { r: LaptopRequest; meta?: LaptopMeta; showSpec: boolean }) {
  const tier = meta?.spec_tiers.find((t) => t.key === r.spec_tier)
  return (
    <>
      <div className="card">
        <h2>Data pemohon</h2>
        <dl className="kv">
          <dt>Nama</dt><dd>{r.requester_name} <span className="small muted">({r.requester_email})</span></dd>
          <dt>NIP / NIDN</dt><dd>{r.requester_identifier || '-'}</dd>
          <dt>Status</dt><dd>{labelOf(meta?.staff_types, r.staff_type)}</dd>
          <dt>Unit / Prodi</dt><dd>{r.department}</dd>
          <dt>Kebutuhan</dt><dd>{labelOf(meta?.usage_types, r.usage_type)}</dd>
          <dt>Perangkat saat ini</dt><dd>{r.current_device || '-'}</dd>
          <dt>Dibutuhkan</dt><dd>{r.needed_by ? tanggal(r.needed_by) : '-'}</dd>
          <dt>Alasan</dt><dd className="pre">{r.reason}</dd>
        </dl>
      </div>
      {showSpec && r.spec_cpu && (
        <div className="card">
          <h2>Spesifikasi dari Biro TI {tier && <span className="badge l-verified">{tier.label}</span>}</h2>
          <dl className="kv">
            <dt>Prosesor</dt><dd>{r.spec_cpu}</dd>
            <dt>RAM</dt><dd>{r.spec_ram || '-'}</dd>
            <dt>Penyimpanan</dt><dd>{r.spec_storage || '-'}</dd>
            <dt>Layar</dt><dd>{r.spec_display || '-'}</dd>
            <dt>Grafis</dt><dd>{r.spec_gpu || '-'}</dd>
            <dt>Sistem operasi</dt><dd>{r.spec_os || '-'}</dd>
            {r.spec_other && (<><dt>Lainnya</dt><dd className="pre">{r.spec_other}</dd></>)}
            {r.spec_budget != null && (<><dt>Perkiraan anggaran</dt><dd>{rupiah(r.spec_budget)}</dd></>)}
          </dl>
        </div>
      )}
    </>
  )
}

function LetterButtons({ r }: { r: LaptopRequest }) {
  if (r.status !== 'approved') return null
  return (
    <div className="row">
      <a className="btn ghost" href={`/api/laptop/${r.id}/letter`} target="_blank" rel="noopener">Lihat Surat</a>
      <a className="btn" href={`/api/laptop/${r.id}/letter?download=1`}>Unduh Surat Rekomendasi (PDF)</a>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Dosen/Tendik
// ---------------------------------------------------------------------------

export function LaptopListPage() {
  const { data: rows, isLoading } = useQuery<LaptopRequest[]>({ queryKey: ['laptop-mine'], queryFn: () => apiFetch('/api/laptop') })
  const { data: meta } = useMeta()
  const count = (...s: string[]) => rows?.filter((r) => s.includes(r.status)).length ?? 0

  return (
    <div>
      <div className="row between" style={{ marginBottom: 14 }}>
        <div>
          <span className="badge">Dosen/Tendik</span>
          <h1 style={{ margin: '6px 0 0' }}>Permintaan Laptop</h1>
          <p className="muted" style={{ margin: 0 }}>Ajukan kebutuhan laptop beserta alasannya. Biro TI memverifikasi spesifikasi yang sesuai, lalu menerbitkan surat rekomendasi untuk pengadaan.</p>
        </div>
        <Link className="btn" to="/laptop/new">+ Ajukan Permintaan</Link>
      </div>
      <div className="grid g3" style={{ marginBottom: 16 }}>
        <div className="stat"><b>{count('submitted', 'verified')}</b><span>Sedang diverifikasi</span></div>
        <div className="stat"><b>{count('approved')}</b><span>Disetujui (surat siap diunduh)</span></div>
        <div className="stat"><b>{count('rejected')}</b><span>Ditolak</span></div>
      </div>
      <div className="card">
        <table>
          <thead><tr><th>Nomor</th><th>Kebutuhan</th><th>Status</th><th>Diajukan</th><th></th></tr></thead>
          <tbody>
            {isLoading && <tr><td colSpan={5} className="muted">Memuat...</td></tr>}
            {rows && rows.length === 0 && <tr><td colSpan={5} className="muted">Belum ada permintaan. Klik "Ajukan Permintaan" untuk memulai.</td></tr>}
            {rows?.map((r) => (
              <tr key={r.id}>
                <td className="mono"><Link to={`/laptop/${r.id}`}>{r.request_number}</Link></td>
                <td>{labelOf(meta?.usage_types, r.usage_type)}</td>
                <td><StatusBadge status={r.status} /></td>
                <td className="small">{fmtDate(r.created_at)}</td>
                <td>{r.status === 'approved' && <a className="btn sm ghost" href={`/api/laptop/${r.id}/letter?download=1`}>Surat</a>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function LaptopFormPage() {
  const { user } = useAuth()
  const { data: meta } = useMeta()
  const navigate = useNavigate()
  const qc = useQueryClient()
  const [form, setForm] = useState({
    staff_type: 'dosen',
    identifier: user?.identifier ?? '',
    department: user?.department ?? '',
    usage_type: '',
    reason: '',
    current_device: '',
    needed_by: '',
  })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })
  const today = new Date().toISOString().slice(0, 10)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await apiFetch<{ id: number }>('/api/laptop', { method: 'POST', body: JSON.stringify(form) })
      await qc.invalidateQueries({ queryKey: ['laptop-mine'] })
      navigate(`/laptop/${res.id}`, { state: { created: true } })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="narrow">
      <p><Link to="/laptop">&larr; Permintaan saya</Link></p>
      <div className="card">
        <h1>Ajukan Permintaan Laptop</h1>
        <p className="muted">Diajukan sebagai <b>{user?.full_name}</b> ({user?.email}). Admin Biro TI akan menilai alasan Anda dan menetapkan spesifikasi yang sesuai.</p>
        {error && <div className="alert error">{error}</div>}
        <form onSubmit={submit}>
          <div className="grid g2">
            <div className="field"><label htmlFor="staff_type">Status kepegawaian *</label>
              <select id="staff_type" value={form.staff_type} onChange={set('staff_type')}>
                {meta?.staff_types.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
              </select></div>
            <div className="field"><label htmlFor="identifier">NIP / NIDN</label>
              <input id="identifier" type="text" maxLength={40} value={form.identifier} onChange={set('identifier')} /></div>
          </div>
          <div className="field"><label htmlFor="department">Unit kerja / Prodi *</label>
            <input id="department" type="text" required maxLength={120} value={form.department} onChange={set('department')} placeholder="Contoh: Prodi Informatika / Bagian Keuangan" /></div>
          <div className="field"><label htmlFor="usage_type">Kebutuhan utama *</label>
            <select id="usage_type" required value={form.usage_type} onChange={set('usage_type')}>
              <option value="">Pilih kebutuhan...</option>
              {meta?.usage_types.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select></div>
          <div className="field"><label htmlFor="reason">Alasan permintaan *</label>
            <textarea id="reason" required minLength={30} maxLength={3000} rows={6} value={form.reason} onChange={set('reason')} />
            <div className="small muted">Jelaskan pekerjaan yang membutuhkan laptop, aplikasi yang dipakai (mis. SPSS, AutoCAD, Visual Studio), dan kendala perangkat saat ini. Minimal 30 karakter ({form.reason.trim().length}/30).</div></div>
          <div className="field"><label htmlFor="current_device">Perangkat yang dipakai sekarang</label>
            <input id="current_device" type="text" maxLength={255} value={form.current_device} onChange={set('current_device')} placeholder="Contoh: Laptop pribadi Core i3, RAM 4 GB, tahun 2017 / belum ada" /></div>
          <div className="field"><label htmlFor="needed_by">Dibutuhkan paling lambat</label>
            <input id="needed_by" type="date" min={today} value={form.needed_by} onChange={set('needed_by')} /></div>
          <div className="row">
            <button className="btn" disabled={busy}>{busy ? 'Mengirim...' : 'Kirim Permintaan'}</button>
            <Link className="btn ghost" to="/laptop">Batal</Link>
          </div>
        </form>
      </div>
    </div>
  )
}

export function LaptopDetailPage() {
  const { id } = useParams()
  const { isAdmin } = useAuth()
  const qc = useQueryClient()
  const { data: meta } = useMeta()
  const { data, error } = useQuery<{ request: LaptopRequest }>({ queryKey: ['laptop', id], queryFn: () => apiFetch(`/api/laptop/${id}`) })
  const [msg, setMsg] = useState('')

  if (error) return <div className="alert error">{(error as Error).message}</div>
  if (!data) return <p className="muted">Memuat...</p>
  const r = data.request

  const cancel = async () => {
    if (!window.confirm('Batalkan permintaan ini? Permintaan yang dibatalkan tidak dapat diaktifkan kembali.')) return
    try {
      await apiFetch(`/api/laptop/${r.id}/cancel`, { method: 'POST' })
      await qc.invalidateQueries({ queryKey: ['laptop', id] })
      await qc.invalidateQueries({ queryKey: ['laptop-mine'] })
    } catch (err) {
      setMsg((err as Error).message)
    }
  }

  return (
    <div>
      <p><Link to={isAdmin ? '/admin/laptop' : '/laptop'}>&larr; {isAdmin ? 'Semua permintaan' : 'Permintaan saya'}</Link></p>
      <div className="row between" style={{ marginBottom: 14 }}>
        <div>
          <StatusBadge status={r.status} />
          <h1 style={{ margin: '6px 0 0' }}>Permintaan {r.request_number}</h1>
          <p className="muted" style={{ margin: 0 }}>Diajukan {fmtDate(r.created_at)}</p>
        </div>
        <LetterButtons r={r} />
      </div>
      {msg && <div className="alert error">{msg}</div>}
      {r.status === 'approved' && (
        <div className="alert success">Disetujui {fmtDate(r.decided_at)} dengan nomor surat <b>{r.letter_number}</b>. Unduh surat rekomendasi lalu serahkan ke bagian pengadaan (procurement). Surat memuat QR untuk verifikasi keaslian.</div>
      )}
      {r.status === 'rejected' && <div className="alert error">Permintaan ditolak {fmtDate(r.decided_at)}.</div>}
      {r.status === 'verified' && <div className="alert">Spesifikasi sudah diverifikasi Biro TI dan menunggu keputusan persetujuan.</div>}
      {r.status === 'submitted' && <div className="alert">Permintaan sedang menunggu verifikasi spesifikasi oleh Admin Biro TI.</div>}
      {r.admin_note && (r.status === 'approved' || r.status === 'rejected') && (
        <div className="card"><h2>Catatan Biro TI</h2><p className="pre" style={{ margin: 0 }}>{r.admin_note}</p></div>
      )}
      <RequestDetail r={r} meta={meta} showSpec={r.status !== 'submitted'} />
      {!isAdmin && (r.status === 'submitted' || r.status === 'verified') && (
        <button className="btn ghost" onClick={cancel}>Batalkan permintaan</button>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Admin / Superadmin
// ---------------------------------------------------------------------------

export function AdminLaptopListPage() {
  const [status, setStatus] = useState('open')
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const { data: meta } = useMeta()
  const { data } = useQuery<{ rows: LaptopRequest[]; counts: Record<string, number> }>({
    queryKey: ['admin-laptop', status, search],
    queryFn: () => apiFetch(`/api/admin/laptop?status=${encodeURIComponent(status)}&q=${encodeURIComponent(search)}`),
  })
  const c = (k: string) => data?.counts?.[k] ?? 0

  return (
    <div>
      <h1>Permintaan Laptop</h1>
      <p className="muted">Verifikasi spesifikasi yang cocok untuk tiap permintaan Dosen/Tendik, lalu setujui atau tolak.</p>
      <div className="grid g3" style={{ marginBottom: 16 }}>
        <button className="stat stat-btn" onClick={() => setStatus('submitted')}><b>{c('submitted')}</b><span>Menunggu verifikasi</span></button>
        <button className="stat stat-btn" onClick={() => setStatus('verified')}><b>{c('verified')}</b><span>Menunggu keputusan</span></button>
        <button className="stat stat-btn" onClick={() => setStatus('approved')}><b>{c('approved')}</b><span>Disetujui</span></button>
      </div>
      <form className="card row" onSubmit={(e) => { e.preventDefault(); setSearch(q) }}>
        <input type="search" placeholder="Cari nomor / nama / unit / nomor surat" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 200 }} aria-label="Cari" />
        <select value={status} onChange={(e) => setStatus(e.target.value)} style={{ width: 'auto' }} aria-label="Status">
          <option value="open">Belum diputuskan</option>
          <option value="">Semua status</option>
          {Object.entries(LAPTOP_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="btn">Cari</button>
      </form>
      <div className="card">
        <table>
          <thead><tr><th>Nomor</th><th>Pemohon</th><th>Unit</th><th>Kebutuhan</th><th>Status</th><th>Diajukan</th></tr></thead>
          <tbody>
            {data && data.rows.length === 0 && <tr><td colSpan={6} className="muted">Tidak ada permintaan.</td></tr>}
            {data?.rows.map((r) => (
              <tr key={r.id}>
                <td className="mono"><Link to={`/admin/laptop/${r.id}`}>{r.request_number}</Link></td>
                <td>{r.requester_name}<br /><span className="small muted">{labelOf(meta?.staff_types, r.staff_type)}</span></td>
                <td>{r.department}</td>
                <td>{labelOf(meta?.usage_types, r.usage_type)}</td>
                <td><StatusBadge status={r.status} /></td>
                <td className="small">{fmtDate(r.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

type SpecForm = {
  spec_tier: string
  spec_cpu: string
  spec_ram: string
  spec_storage: string
  spec_display: string
  spec_gpu: string
  spec_os: string
  spec_other: string
  spec_budget: string
  admin_note: string
}

export function AdminLaptopDetailPage() {
  const { id } = useParams()
  const qc = useQueryClient()
  const { data: meta } = useMeta()
  const { data, error } = useQuery<{ request: LaptopRequest; signer_ready?: boolean }>({
    queryKey: ['laptop', id],
    queryFn: () => apiFetch(`/api/laptop/${id}`),
  })
  const [f, setF] = useState<SpecForm | null>(null)
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (data && !f) {
      const r = data.request
      setF({
        spec_tier: r.spec_tier ?? '',
        spec_cpu: r.spec_cpu ?? '',
        spec_ram: r.spec_ram ?? '',
        spec_storage: r.spec_storage ?? '',
        spec_display: r.spec_display ?? '',
        spec_gpu: r.spec_gpu ?? '',
        spec_os: r.spec_os ?? '',
        spec_other: r.spec_other ?? '',
        spec_budget: r.spec_budget != null ? String(r.spec_budget) : '',
        admin_note: r.admin_note ?? '',
      })
    }
  }, [data, f])

  if (error) return <div className="alert error">{(error as Error).message}</div>
  if (!data || !f) return <p className="muted">Memuat...</p>
  const r = data.request
  const open = r.status === 'submitted' || r.status === 'verified'
  const set = (k: keyof SpecForm) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const pickTier = (key: string) => {
    const t = meta?.spec_tiers.find((x) => x.key === key)
    if (!t || key === 'kustom') {
      setF({ ...f, spec_tier: key })
      return
    }
    setF({ ...f, spec_tier: key, spec_cpu: t.cpu, spec_ram: t.ram, spec_storage: t.storage, spec_display: t.display, spec_gpu: t.gpu, spec_os: t.os, spec_other: t.other })
  }

  const act = async (action: 'save' | 'approve' | 'reject') => {
    if (action === 'approve' && !window.confirm('Setujui permintaan? Surat rekomendasi bernomor akan diterbitkan dengan tanda tangan Kepala Biro IT dan tidak dapat diubah.')) return
    if (action === 'reject' && !window.confirm('Tolak permintaan? Pemohon akan diberi tahu. Pastikan alasan penolakan sudah ditulis di kolom catatan.')) return
    setBusy(true)
    setMsg(null)
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/laptop/${r.id}/review`, { method: 'POST', body: JSON.stringify({ action, ...f }) })
      setMsg({ type: 'success', text: res.message })
      await qc.invalidateQueries({ queryKey: ['laptop', id] })
      await qc.invalidateQueries({ queryKey: ['admin-laptop'] })
    } catch (err) {
      setMsg({ type: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <p><Link to="/admin/laptop">&larr; Semua permintaan</Link></p>
      <div className="row between" style={{ marginBottom: 14 }}>
        <div>
          <StatusBadge status={r.status} />
          <h1 style={{ margin: '6px 0 0' }}>Permintaan {r.request_number}</h1>
          <p className="muted" style={{ margin: 0 }}>Diajukan {fmtDate(r.created_at)}{r.reviewed_by_name ? ` · Ditinjau oleh ${r.reviewed_by_name}` : ''}</p>
        </div>
        <LetterButtons r={r} />
      </div>
      {msg && <div className={`alert ${msg.type}`}>{msg.text}</div>}
      <div className="split">
        <div>
          <RequestDetail r={r} meta={meta} showSpec={!open} />
          {!open && r.admin_note && <div className="card"><h2>Catatan</h2><p className="pre" style={{ margin: 0 }}>{r.admin_note}</p></div>}
        </div>
        {open && (
          <div className="card">
            <h2>Verifikasi spesifikasi</h2>
            {data.signer_ready === false && (
              <div className="alert error">Identitas &amp; tanda tangan Kepala Biro IT belum diatur. Superadmin harus melengkapinya di menu Penandatangan Surat sebelum permintaan dapat disetujui.</div>
            )}
            <div className="field"><label htmlFor="spec_tier">Paket acuan</label>
              <select id="spec_tier" value={f.spec_tier} onChange={(e) => pickTier(e.target.value)}>
                <option value="">Pilih paket untuk mengisi otomatis...</option>
                {meta?.spec_tiers.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
              </select>
              <div className="small muted">Semua kolom tetap bisa diubah agar sesuai kebutuhan pemohon.</div></div>
            <div className="field"><label htmlFor="spec_cpu">Prosesor *</label><input id="spec_cpu" type="text" maxLength={160} value={f.spec_cpu} onChange={set('spec_cpu')} /></div>
            <div className="grid g2">
              <div className="field"><label htmlFor="spec_ram">RAM *</label><input id="spec_ram" type="text" maxLength={80} value={f.spec_ram} onChange={set('spec_ram')} /></div>
              <div className="field"><label htmlFor="spec_storage">Penyimpanan *</label><input id="spec_storage" type="text" maxLength={80} value={f.spec_storage} onChange={set('spec_storage')} /></div>
            </div>
            <div className="grid g2">
              <div className="field"><label htmlFor="spec_display">Layar *</label><input id="spec_display" type="text" maxLength={120} value={f.spec_display} onChange={set('spec_display')} /></div>
              <div className="field"><label htmlFor="spec_gpu">Grafis</label><input id="spec_gpu" type="text" maxLength={120} value={f.spec_gpu} onChange={set('spec_gpu')} /></div>
            </div>
            <div className="field"><label htmlFor="spec_os">Sistem operasi *</label><input id="spec_os" type="text" maxLength={120} value={f.spec_os} onChange={set('spec_os')} /></div>
            <div className="field"><label htmlFor="spec_other">Kelengkapan lain</label><textarea id="spec_other" rows={3} maxLength={1000} value={f.spec_other} onChange={set('spec_other')} /></div>
            <div className="field"><label htmlFor="spec_budget">Perkiraan anggaran (Rp)</label><input id="spec_budget" type="text" inputMode="numeric" maxLength={20} value={f.spec_budget} onChange={set('spec_budget')} placeholder="Opsional, contoh 15000000" /></div>
            <div className="field"><label htmlFor="admin_note">Catatan untuk pemohon / alasan penolakan</label><textarea id="admin_note" rows={3} maxLength={1000} value={f.admin_note} onChange={set('admin_note')} /></div>
            <div className="row">
              <button className="btn ghost" disabled={busy} onClick={() => act('save')}>Simpan spesifikasi</button>
              <button className="btn" disabled={busy} onClick={() => act('approve')}>Setujui</button>
              <button className="btn ghost" disabled={busy} onClick={() => act('reject')}>Tolak</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Superadmin: penandatangan surat
// ---------------------------------------------------------------------------

const SETTING_FIELDS: Array<{ key: string; label: string; required: boolean; max: number; hint?: string }> = [
  { key: 'signer_name', label: 'Nama lengkap & gelar Kepala Biro IT', required: true, max: 120 },
  { key: 'signer_nip', label: 'NIP', required: false, max: 40 },
  { key: 'signer_title', label: 'Jabatan', required: true, max: 160 },
  { key: 'org_name', label: 'Nama institusi', required: true, max: 160 },
  { key: 'unit_name', label: 'Unit penerbit', required: true, max: 160 },
  { key: 'org_address', label: 'Alamat / kontak (baris kop)', required: false, max: 255 },
  { key: 'city', label: 'Kota', required: true, max: 60 },
  { key: 'code', label: 'Kode nomor surat', required: true, max: 30, hint: 'Format nomor: 001/KODE/XII/2026' },
  { key: 'recipient', label: 'Ditujukan kepada', required: true, max: 160 },
]

export function LetterSettingsPage() {
  const qc = useQueryClient()
  const { data } = useQuery<{ values: Record<string, string>; has_signature: boolean }>({
    queryKey: ['letter-settings'],
    queryFn: () => apiFetch('/api/admin/letter-settings'),
  })
  const [v, setV] = useState<Record<string, string> | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)
  const [sigVersion, setSigVersion] = useState(0)

  useEffect(() => {
    if (data && !v) setV(data.values)
  }, [data, v])
  if (!data || !v) return <p className="muted">Memuat...</p>

  const save = async (e: FormEvent) => {
    e.preventDefault()
    setMsg(null)
    try {
      await apiFetch('/api/admin/letter-settings', { method: 'POST', body: JSON.stringify(v) })
      if (file) {
        const form = new FormData()
        form.append('signature', file)
        await apiUpload('/api/admin/letter-settings/signature', form)
        setFile(null)
        setSigVersion((x) => x + 1)
      }
      await qc.invalidateQueries({ queryKey: ['letter-settings'] })
      setMsg({ type: 'success', text: 'Pengaturan surat disimpan.' })
    } catch (err) {
      setMsg({ type: 'error', text: (err as Error).message })
    }
  }

  return (
    <div className="narrow">
      <div className="card">
        <h1>Penandatangan Surat Rekomendasi</h1>
        <p className="muted">Identitas Kepala Biro IT dan kop surat untuk surat rekomendasi pengadaan laptop. Perubahan hanya berlaku untuk surat yang disetujui setelahnya; surat lama tetap memakai penandatangan saat disetujui.</p>
        {msg && <div className={`alert ${msg.type}`}>{msg.text}</div>}
        <form onSubmit={save}>
          {SETTING_FIELDS.map((s) => (
            <div className="field" key={s.key}>
              <label htmlFor={s.key}>{s.label}{s.required ? ' *' : ''}</label>
              <input id={s.key} type="text" required={s.required} maxLength={s.max} value={v[s.key] ?? ''} onChange={(e) => setV({ ...v, [s.key]: e.target.value })} />
              {s.hint && <div className="small muted">{s.hint}</div>}
            </div>
          ))}
          <div className="field">
            <label htmlFor="signature">Gambar tanda tangan (PNG/JPG, maks. 1 MB)</label>
            {data.has_signature && (
              <p><img src={`/api/admin/letter-settings/signature?v=${sigVersion}`} alt="Tanda tangan aktif" style={{ maxHeight: 90, border: '1px solid var(--border)', borderRadius: 8, padding: 6, background: '#fff' }} /></p>
            )}
            <input id="signature" type="file" accept="image/png,image/jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <div className="small muted">Gunakan PNG berlatar transparan. {data.has_signature ? 'Kosongkan bila tidak ingin mengganti.' : 'Wajib diunggah sebelum permintaan dapat disetujui.'}</div>
          </div>
          <button className="btn">Simpan</button>
        </form>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Publik: verifikasi keaslian surat (tujuan QR)
// ---------------------------------------------------------------------------

export function VerifyLetterPage() {
  const { code } = useParams()
  const { data, isLoading } = useQuery<{
    valid: boolean
    letter_number?: string
    letter_date?: string
    requester_name?: string
    department?: string
    spec_summary?: string
    signer_name?: string
    signer_title?: string
    issuer?: string
  }>({ queryKey: ['verify', code], queryFn: () => apiFetch(`/api/verify/${encodeURIComponent(code ?? '')}`) })

  if (isLoading) return <p className="muted">Memeriksa surat...</p>
  return (
    <div className="narrow">
      {data?.valid ? (
        <div className="card verify-ok">
          <span className="badge l-approved">Surat asli</span>
          <h1 style={{ marginTop: 8 }}>Surat rekomendasi terverifikasi</h1>
          <p className="muted">Surat ini benar diterbitkan oleh {data.issuer}.</p>
          <dl className="kv">
            <dt>Nomor surat</dt><dd className="mono">{data.letter_number}</dd>
            <dt>Tanggal</dt><dd>{data.letter_date}</dd>
            <dt>Pemohon</dt><dd>{data.requester_name}</dd>
            <dt>Unit / Prodi</dt><dd>{data.department}</dd>
            <dt>Spesifikasi minimum</dt><dd>{data.spec_summary}</dd>
            <dt>Ditandatangani</dt><dd>{data.signer_name}<br /><span className="small muted">{data.signer_title}</span></dd>
          </dl>
          <p className="small muted" style={{ marginTop: 12 }}>Pastikan isi surat yang Anda terima sama dengan data di atas. Bila berbeda, surat tersebut tidak sah.</p>
        </div>
      ) : (
        <div className="card verify-bad">
          <span className="badge l-rejected">Tidak ditemukan</span>
          <h1 style={{ marginTop: 8 }}>Surat tidak dapat diverifikasi</h1>
          <p>Kode <span className="mono">{code}</span> tidak terdaftar sebagai surat rekomendasi yang disetujui. Hubungi Biro Teknologi Informasi untuk konfirmasi.</p>
        </div>
      )}
    </div>
  )
}
