import { confirmDialog } from '../dialog'
import { FormEvent, useEffect, useState } from 'react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, ClipboardCheck, FileSignature, Laptop, Mail, Search, Send, ShieldCheck, ShieldX } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  apiFetch,
  apiUpload,
  fmtDate,
  LAPTOP_STATUS_LABELS,
  labelOf,
  LaptopMeta,
  LaptopRequest,
  LaptopSpec,
} from '../api/client'

function useMeta() {
  return useQuery<LaptopMeta>({ queryKey: ['laptop-meta'], queryFn: () => apiFetch('/api/laptop/meta'), staleTime: Infinity })
}

function StatusBadge({ status }: { status: string }) {
  return <span className={`badge l-${status}`}>{LAPTOP_STATUS_LABELS[status] ?? status}</span>
}

const STEPS = ['Diajukan', 'Diverifikasi Biro TI', 'Disetujui']

/** Langkah proses permintaan; ditolak/dibatalkan ditampilkan sebagai akhir alur. */
function Steps({ status }: { status: string }) {
  if (status === 'rejected' || status === 'cancelled') return <p className="small muted" style={{ margin: '10px 0 0' }}>Alur dihentikan: {LAPTOP_STATUS_LABELS[status]}.</p>
  const at = status === 'approved' ? 3 : status === 'verified' ? 2 : 1
  return (
    <ol className="steps" aria-label="Tahap permintaan">
      {STEPS.map((label, i) => (
        <li key={label} className={i + 1 < at ? 'done' : i + 1 === at ? 'now' : ''} aria-current={i + 1 === at ? 'step' : undefined}><i>{i + 1 < at || at === 3 ? <CheckCircle2 size={16} aria-hidden /> : i + 1}</i><span>{label}</span></li>
      ))}
    </ol>
  )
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
          <h2>Spesifikasi dari Biro TI {r.spec_tier && <span className="badge l-verified">{r.spec_tier}</span>}</h2>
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

function LetterButtons({ href }: { href: string }) {
  return (
    <div className="row">
      <a className="btn ghost" href={href} target="_blank" rel="noopener">Lihat Surat</a>
      <a className="btn" href={`${href}${href.includes('?') ? '&' : '?'}download=1`}>Unduh Surat Rekomendasi (PDF)</a>
    </div>
  )
}

// ---------------------------------------------------------------------------
// Pemohon (akun Dosen/Tendik)
// ---------------------------------------------------------------------------

/** Form permintaan laptop: hanya untuk akun Dosen dan Tendik. Backend memeriksa ulang perannya. */
export function LaptopFormPage() {
  const { user, isLoading, isRequester, isAdmin } = useAuth()
  if (isLoading) return <p className="muted">Memeriksa sesi...</p>
  if (!user || !isRequester) {
    return (
      <div className="card gate">
        <span className="gate-icon"><Laptop size={30} aria-hidden /></span>
        <h1>Permintaan Laptop</h1>
        {user ? (
          <>
            <p>Form ini khusus akun Dosen dan Tendik.</p>
            {isAdmin && <Link to="/admin/laptop" className="btn block">Kelola permintaan laptop</Link>}
          </>
        ) : (
          <>
            <p>Layanan ini khusus Dosen dan Tenaga Kependidikan yang memiliki akun. Masuk untuk mengajukan dan memantau permintaan Anda.</p>
            <Link to="/login" className="btn block">Masuk</Link>
            <p>Belum punya akun? Hubungi Biro Teknologi Informasi.</p>
            <p className="gate-note">Punya kode lacak dari permintaan lama? <Link to="/laptop/lacak">Pantau di sini</Link></p>
          </>
        )}
      </div>
    )
  }
  if (user.force_password_reset) return <Navigate to="/account" replace />
  return <RequesterLaptopPage />
}

function RequesterLaptopPage() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const { data: meta } = useMeta()
  const { data: mine } = useQuery<LaptopRequest[]>({ queryKey: ['laptop-mine', user?.id], queryFn: () => apiFetch('/api/laptop/mine') })
  const empty = { identifier: user?.identifier ?? '', department: user?.department ?? '', usage_type: '', reason: '', current_device: '', needed_by: '', privacy_consent: false }
  const [form, setForm] = useState(empty)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value })
  const today = new Date().toISOString().slice(0, 10)

  const run = async (path: string, body: unknown, done: (res: { request_number?: string }) => void) => {
    setError('')
    setNotice('')
    setBusy(true)
    try {
      done(await apiFetch(path, { method: 'POST', body: JSON.stringify(body) }))
      await qc.invalidateQueries({ queryKey: ['laptop-mine'] })
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run('/api/laptop', form, (res) => {
      setForm(empty)
      setNotice(`Permintaan ${res.request_number} terkirim. Statusnya tampil di daftar "Permintaan saya".`)
    })
  }

  const cancel = async (r: LaptopRequest) => {
    if (await confirmDialog('Batalkan permintaan?', `Permintaan ${r.request_number} akan dibatalkan.`, 'Ya, batalkan', true)) run(`/api/laptop/${r.id}/cancel`, {}, () => setNotice(`Permintaan ${r.request_number} dibatalkan.`))
  }

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Permintaan Laptop</h1>
          <p className="muted">Ajukan laptop kerja. Biro TI memverifikasi spesifikasi, lalu Admin memutuskan dan menerbitkan surat rekomendasi.</p>
        </div>
      </div>
      {notice && <div className="alert success" role="status">{notice}</div>}
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="split">
        <div className="card">
          <div className="card-head"><h2>Ajukan permintaan</h2></div>
          <p className="who">Diajukan sebagai <b>{user?.full_name}</b> · {user?.email} · {labelOf(meta?.staff_types, user?.role ?? '')}</p>
          <form onSubmit={submit}>
            <fieldset className="grp">
              <legend>Data pemohon</legend>
              <div className="grid g2">
                <div className="field"><label htmlFor="department">Unit kerja / Prodi *</label>
                  <input id="department" type="text" required maxLength={120} value={form.department} onChange={set('department')} placeholder="Contoh: Prodi Informatika" /></div>
                <div className="field"><label htmlFor="identifier">NIP / NIDN</label>
                  <input id="identifier" type="text" maxLength={40} value={form.identifier} onChange={set('identifier')} /></div>
              </div>
            </fieldset>
            <fieldset className="grp">
              <legend>Kebutuhan</legend>
              <div className="field"><label htmlFor="usage_type">Kebutuhan utama *</label>
                <select id="usage_type" required value={form.usage_type} onChange={set('usage_type')}>
                  <option value="">Pilih kebutuhan...</option>
                  {meta?.usage_types.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
                </select></div>
              <div className="field"><label htmlFor="reason">Keperluan / alasan *</label>
                <textarea id="reason" required minLength={30} maxLength={3000} rows={5} value={form.reason} onChange={set('reason')} />
                <div className="small muted">Jelaskan pekerjaan, aplikasi yang dipakai, dan kendala perangkat saat ini. Minimal 30 karakter ({form.reason.trim().length}/30).</div></div>
              <div className="grid g2">
                <div className="field"><label htmlFor="current_device">Perangkat yang dipakai sekarang</label>
                  <input id="current_device" type="text" maxLength={255} value={form.current_device} onChange={set('current_device')} /></div>
                <div className="field"><label htmlFor="needed_by">Dibutuhkan paling lambat</label>
                  <input id="needed_by" type="date" min={today} value={form.needed_by} onChange={set('needed_by')} /></div>
              </div>
            </fieldset>
            <label className="consent small"><input type="checkbox" required checked={form.privacy_consent} onChange={(e) => setForm({ ...form, privacy_consent: e.target.checked })} /> Saya menyetujui data pribadi saya diproses untuk permintaan ini sesuai UU Pelindungan Data Pribadi.</label>
            <button className="btn block" disabled={busy}><Send size={18} aria-hidden />{busy ? 'Mengirim...' : 'Kirim Permintaan'}</button>
          </form>
        </div>
        <section aria-labelledby="mine-title">
          <h2 id="mine-title" className="dash-title" style={{ marginTop: 0 }}>Permintaan saya</h2>
          {mine?.length === 0 && (
            <div className="card empty">
              <i><Laptop size={24} aria-hidden /></i>
              <p>Belum ada permintaan. Isi form di samping untuk mengajukan laptop.</p>
            </div>
          )}
          {mine?.map((r) => (
            <div key={r.id} className="card">
              <div className="row between"><span className="mono small">{r.request_number}</span><StatusBadge status={r.status} /></div>
              <p style={{ margin: '8px 0 0' }}><b>{labelOf(meta?.usage_types, r.usage_type)}</b></p>
              <p className="small muted" style={{ margin: '2px 0 0' }}>Diajukan {fmtDate(r.created_at)}</p>
              <Steps status={r.status} />
              {r.admin_note && <p className="small pre"><b>{r.status === 'rejected' ? 'Alasan penolakan' : 'Catatan Biro TI'}:</b> {r.admin_note}</p>}
              {r.status === 'approved' && (
                <>
                  <p className="small">Nomor surat <b>{r.letter_number}</b></p>
                  <LetterButtons href={`/api/laptop/${r.id}/letter`} />
                </>
              )}
              {(r.status === 'submitted' || r.status === 'verified') && (
                <p style={{ margin: '12px 0 0' }}><button className="btn sm ghost" disabled={busy} onClick={() => cancel(r)}>Batalkan</button></p>
              )}
            </div>
          ))}
        </section>
      </div>
    </div>
  )
}

export function LaptopTrackPage() {
  const { data: meta } = useMeta()
  const [number, setNumber] = useState('')
  const [token, setToken] = useState('')
  const [email, setEmail] = useState('')
  const [r, setR] = useState<LaptopRequest | null>(null)
  const [msg, setMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  const call = async (path: string, body: unknown, then: (res: { request: LaptopRequest; message?: string }) => void) => {
    setMsg(null)
    try {
      then(await apiFetch(path, { method: 'POST', body: JSON.stringify(body) }))
    } catch (err) {
      setMsg({ type: 'error', text: (err as Error).message })
    }
  }
  const auth = { request_number: number, token }

  return (
    <div className="narrow">
      <Link to="/laptop" className="back"><ArrowLeft size={16} aria-hidden />Permintaan laptop</Link>
      {msg && <div className={`alert ${msg.type}`}>{msg.text}</div>}
      {!r ? (
        <>
          <form className="card" onSubmit={(e) => { e.preventDefault(); call('/api/laptop/track', auth, (res) => setR(res.request)) }}>
            <div className="blog-hero compact in-card"><span className="chip"><Laptop size={14} aria-hidden />Permintaan Laptop</span><h1>Pantau Permintaan Laptop</h1><p>Masukkan nomor permintaan dan kode lacak dari email Anda.</p></div>
            <div className="field"><label htmlFor="number">Nomor permintaan</label><input id="number" type="text" required placeholder="LPT-2026-0001" value={number} onChange={(e) => setNumber(e.target.value)} /></div>
            <div className="field"><label htmlFor="token">Kode lacak</label><input id="token" type="text" required className="mono" value={token} onChange={(e) => setToken(e.target.value)} /></div>
            <button className="btn"><Search size={16} aria-hidden />Lihat</button>
          </form>
          <form className="card" onSubmit={(e) => { e.preventDefault(); call('/api/laptop/resend', { request_number: number, email }, (res) => setMsg({ type: 'success', text: res.message ?? '' })) }}>
            <h2><Mail size={18} aria-hidden />Lupa kode lacak?</h2>
            <p className="small muted">Isi nomor permintaan di atas, lalu email yang dipakai saat mengajukan.</p>
            <div className="field"><input type="email" required aria-label="Email pemohon" placeholder="Email pemohon" value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <button className="btn sm ghost">Kirim Ulang Kode</button>
          </form>
        </>
      ) : (
        <>
          <div className="row between" style={{ marginBottom: 14 }}>
            <div>
              <StatusBadge status={r.status} />
              <h1 style={{ margin: '6px 0 0' }}>Permintaan {r.request_number}</h1>
              <p className="muted" style={{ margin: 0 }}>Diajukan {fmtDate(r.created_at)}</p>
            </div>
            {r.status === 'approved' && <LetterButtons href={`/api/laptop/track/letter?${new URLSearchParams(auth)}`} />}
          </div>
          {r.status === 'approved' && <div className="alert success" role="status">Disetujui dengan nomor surat <b>{r.letter_number}</b>. Unduh surat rekomendasi lalu serahkan ke bagian pengadaan.</div>}
          {r.status === 'rejected' && <div className="alert error" role="alert">Permintaan ditolak {fmtDate(r.decided_at)}.</div>}
          {r.status === 'verified' && <div className="alert">Spesifikasi sudah diverifikasi dan menunggu keputusan.</div>}
          {r.status === 'submitted' && <div className="alert">Menunggu pemeriksaan Admin Biro TI.</div>}
          {r.admin_note && <div className="card"><h2>{r.status === 'rejected' ? 'Alasan penolakan' : 'Catatan Biro TI'}</h2><p className="pre" style={{ margin: 0 }}>{r.admin_note}</p></div>}
          <RequestDetail r={r} meta={meta} showSpec={r.status !== 'submitted'} />
          <div className="row">
            <button className="btn sm ghost" onClick={() => setR(null)}>Cari lain</button>
            {(r.status === 'submitted' || r.status === 'verified') && (
              <button className="btn sm ghost" onClick={async () => (await confirmDialog('Batalkan permintaan?', 'Permintaan ini akan dibatalkan.', 'Ya, batalkan', true)) && call('/api/laptop/track/cancel', auth, (res) => setR(res.request))}>Batalkan permintaan</button>
            )}
          </div>
        </>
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
  const chips: Array<[string, string, number | null]> = [
    ['open', 'Belum diputuskan', c('submitted') + c('verified')],
    ['submitted', 'Menunggu verifikasi', c('submitted')],
    ['verified', 'Menunggu keputusan', c('verified')],
    ['approved', 'Disetujui', c('approved')],
    ['rejected', 'Ditolak', c('rejected')],
    ['', 'Semua', null],
  ]

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Permintaan Laptop</h1>
          <p className="muted">Pilih spesifikasi yang cocok dari <Link to="/admin/laptop-specs">master data</Link>, lalu setujui atau tolak.</p>
        </div>
        <Link to="/admin/laptop-specs" className="btn ghost"><ClipboardCheck size={18} aria-hidden />Spesifikasi Laptop</Link>
      </div>
      <div className="chips" role="group" aria-label="Filter status">
        {chips.map(([key, label, n]) => (
          <button key={label} type="button" className={`chip-btn${status === key ? ' on' : ''}`} aria-pressed={status === key} onClick={() => setStatus(key)}>
            {label}{n != null && <b>{n}</b>}
          </button>
        ))}
      </div>
      <form className="card filters lap" onSubmit={(e) => { e.preventDefault(); setSearch(q) }}>
        <label className="search"><Search size={18} aria-hidden /><input type="search" placeholder="Cari nomor, nama, unit, atau nomor surat" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cari" /></label>
        <button className="btn">Cari</button>
      </form>
      <div className="card">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Nomor</th><th>Pemohon</th><th>Unit</th><th>Kebutuhan</th><th>Status</th><th>Diajukan</th></tr></thead>
            <tbody>
              {data && data.rows.length === 0 && <tr><td colSpan={6} className="muted">Tidak ada permintaan.</td></tr>}
              {data?.rows.map((r) => (
                <tr key={r.id}>
                  <td className="mono nowrap"><Link to={`/admin/laptop/${r.id}`}>{r.request_number}</Link></td>
                  <td><b>{r.requester_name}</b><div className="small muted">{labelOf(meta?.staff_types, r.staff_type)}</div></td>
                  <td>{r.department}</td>
                  <td>{labelOf(meta?.usage_types, r.usage_type)}</td>
                  <td><StatusBadge status={r.status} /></td>
                  <td className="small nowrap">{fmtDate(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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
  const [mail, setMail] = useState({ to: '', message: '' })
  const { data: specs } = useQuery<LaptopSpec[]>({ queryKey: ['laptop-specs'], queryFn: () => apiFetch('/api/admin/laptop-specs') })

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

  if (error) return <div className="alert error" role="alert">{(error as Error).message}</div>
  if (!data || !f) return <p className="muted">Memuat...</p>
  const r = data.request
  const open = r.status === 'submitted' || r.status === 'verified'
  const set = (k: keyof SpecForm) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })

  const pickSpec = (name: string) => {
    const s = specs?.find((x) => x.name === name)
    if (!s) return setF({ ...f, spec_tier: '' })
    setF({ ...f, spec_tier: s.name, spec_cpu: s.cpu, spec_ram: s.ram, spec_storage: s.storage, spec_display: s.display, spec_gpu: s.gpu ?? '', spec_os: s.os, spec_other: s.other ?? '', spec_budget: s.budget != null ? String(s.budget) : '' })
  }

  const forward = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setMsg(null)
    try {
      await apiFetch(`/api/admin/laptop/${r.id}/forward`, { method: 'POST', body: JSON.stringify(mail) })
      setMsg({ type: 'success', text: `Terkirim ke ${mail.to}.` })
      setMail({ to: '', message: '' })
    } catch (err) {
      setMsg({ type: 'error', text: (err as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const act = async (action: 'save' | 'approve' | 'reject') => {
    if (action === 'approve' && !(await confirmDialog('Setujui permintaan?', 'Surat rekomendasi bernomor akan diterbitkan dengan tanda tangan Kepala Biro IT dan tidak dapat diubah.', 'Ya, setujui'))) return
    if (action === 'reject' && !(await confirmDialog('Tolak permintaan?', 'Pemohon akan diberi tahu. Pastikan alasan penolakan sudah ditulis di kolom catatan.', 'Ya, tolak', true))) return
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
      <Link to="/admin/laptop" className="back"><ArrowLeft size={16} aria-hidden />Semua permintaan</Link>
      <div className="card lap-head">
        <div className="row between">
          <div>
            <StatusBadge status={r.status} />
            <h1 style={{ margin: '6px 0 0' }}>Permintaan {r.request_number}</h1>
            <p className="muted small" style={{ margin: 0 }}>Diajukan {fmtDate(r.created_at)}{r.reviewed_by_name ? ` · Ditinjau oleh ${r.reviewed_by_name}` : ''}</p>
          </div>
          {r.status === 'approved' && <LetterButtons href={`/api/laptop/${r.id}/letter`} />}
        </div>
        <Steps status={r.status} />
      </div>
      {msg && <div className={`alert ${msg.type}`} role={msg.type === 'error' ? 'alert' : 'status'}>{msg.text}</div>}
      <div className="split lap-split">
        <div>
          <RequestDetail r={r} meta={meta} showSpec={!open} />
          {!open && r.admin_note && <div className="card"><h2>Catatan</h2><p className="pre" style={{ margin: 0 }}>{r.admin_note}</p></div>}
        </div>
        {open && (
          <div className="card lap-verify">
            <h2><ClipboardCheck size={18} aria-hidden />Verifikasi spesifikasi</h2>
            {data.signer_ready === false && (
              <div className="alert error" role="alert">Identitas &amp; tanda tangan Kepala Biro IT belum diatur. Superadmin harus melengkapinya di menu Penandatangan Surat sebelum permintaan dapat disetujui.</div>
            )}
            <div className="spec-form">
            <div className="field wide"><label htmlFor="spec_tier">Spesifikasi dari master data</label>
              <select id="spec_tier" value={f.spec_tier} onChange={(e) => pickSpec(e.target.value)}>
                <option value="">Isi manual / pilih paket...</option>
                {specs?.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.name}>{s.name}</option>)}
              </select>
              <div className="small muted">Semua kolom tetap bisa diubah agar sesuai kebutuhan pemohon.</div></div>
            <div className="field wide"><label htmlFor="spec_cpu">Prosesor *</label><input id="spec_cpu" type="text" maxLength={160} value={f.spec_cpu} onChange={set('spec_cpu')} /></div>
              <div className="field"><label htmlFor="spec_ram">RAM *</label><input id="spec_ram" type="text" maxLength={80} value={f.spec_ram} onChange={set('spec_ram')} /></div>
              <div className="field"><label htmlFor="spec_storage">Penyimpanan *</label><input id="spec_storage" type="text" maxLength={80} value={f.spec_storage} onChange={set('spec_storage')} /></div>
              <div className="field"><label htmlFor="spec_display">Layar *</label><input id="spec_display" type="text" maxLength={120} value={f.spec_display} onChange={set('spec_display')} /></div>
              <div className="field"><label htmlFor="spec_gpu">Grafis</label><input id="spec_gpu" type="text" maxLength={120} value={f.spec_gpu} onChange={set('spec_gpu')} /></div>
            <div className="field wide"><label htmlFor="spec_os">Sistem operasi *</label><input id="spec_os" type="text" maxLength={120} value={f.spec_os} onChange={set('spec_os')} /></div>
            <div className="field wide"><label htmlFor="spec_other">Kelengkapan lain</label><textarea id="spec_other" rows={3} maxLength={1000} value={f.spec_other} onChange={set('spec_other')} /></div>
            <div className="field wide"><label htmlFor="spec_budget">Perkiraan anggaran (Rp)</label><input id="spec_budget" type="text" inputMode="numeric" maxLength={20} value={f.spec_budget} onChange={set('spec_budget')} placeholder="Opsional, contoh 15000000" /></div>
            <div className="field wide"><label htmlFor="admin_note">Catatan untuk pemohon / alasan penolakan</label><textarea id="admin_note" rows={3} maxLength={1000} value={f.admin_note} onChange={set('admin_note')} /></div>
            </div>
            <div className="lap-actions">
              <button className="btn ghost" disabled={busy} onClick={() => act('save')}>Simpan</button>
              <button className="btn ghost danger" disabled={busy} onClick={() => act('reject')}>Tolak</button>
              <button className="btn" disabled={busy} onClick={() => act('approve')}><CheckCircle2 size={16} aria-hidden />Setujui</button>
            </div>
          </div>
        )}
      </div>
      <form className="card" onSubmit={forward}>
        <h2><Mail size={18} aria-hidden />Teruskan lewat email</h2>
        <p className="small muted">Ringkasan permintaan dan spesifikasi yang tersimpan ikut terkirim. Surat PDF dilampirkan bila sudah disetujui.</p>
        <div className="field"><input type="email" required aria-label="Email tujuan" placeholder="Email tujuan (mis. pimpinan / keuangan)" value={mail.to} onChange={(e) => setMail({ ...mail, to: e.target.value })} /></div>
        <div className="field"><textarea rows={3} maxLength={2000} aria-label="Pesan" placeholder="Pesan pengantar" value={mail.message} onChange={(e) => setMail({ ...mail, message: e.target.value })} /></div>
        <button className="btn sm" disabled={busy}>Kirim Email</button>
      </form>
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

  const GROUPS: Array<[string, string[]]> = [
    ['Penandatangan', ['signer_name', 'signer_nip', 'signer_title']],
    ['Kop surat', ['org_name', 'unit_name', 'org_address', 'city']],
    ['Nomor & tujuan surat', ['code', 'recipient']],
  ]
  const WIDE = ['signer_name', 'org_name', 'unit_name']
  const field = (key: string) => {
    const f = SETTING_FIELDS.find((x) => x.key === key)!
    return (
      <div className={`field${WIDE.includes(key) ? ' wide' : ''}`} key={key}>
        <label htmlFor={key}>{f.label}{f.required ? ' *' : ''}</label>
        <input id={key} type="text" required={f.required} maxLength={f.max} value={v[key] ?? ''} onChange={(e) => setV({ ...v, [key]: e.target.value })} />
        {f.hint && <div className="small muted">{f.hint}</div>}
      </div>
    )
  }

  return (
    <div className="narrow wide-narrow">
      <div className="page-head">
        <div>
          <h1>Penandatangan Surat</h1>
          <p className="muted small">Identitas Kepala Biro IT dan kop surat rekomendasi laptop. Perubahan hanya berlaku untuk surat yang disetujui setelahnya.</p>
        </div>
      </div>
      {msg && <div className={`alert ${msg.type}`} role={msg.type === 'error' ? 'alert' : 'status'}>{msg.text}</div>}
      <form onSubmit={save}>
        {GROUPS.map(([title, keys]) => (
          <div className="card" key={title}>
            <h2><FileSignature size={18} aria-hidden />{title}</h2>
            <div className="spec-form">{keys.map(field)}</div>
          </div>
        ))}
        <div className="card">
          <h2><ShieldCheck size={18} aria-hidden />Tanda tangan elektronik <span className={`badge ${data.has_signature ? 'a-active' : 'a-retired'}`}>{data.has_signature ? 'Sudah diunggah' : 'Belum diunggah'}</span></h2>
          <div className="field">
            <label htmlFor="signature">Gambar tanda tangan Kepala Biro IT (PNG/JPG, maks. 1 MB)</label>
            {data.has_signature && (
              <p><img src={`/api/admin/letter-settings/signature?v=${sigVersion}`} alt="Tanda tangan aktif" style={{ maxHeight: 90, border: '1px solid var(--border)', borderRadius: 8, padding: 6, background: '#fff' }} /></p>
            )}
            <input id="signature" type="file" accept="image/png,image/jpeg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <div className="small muted">Gambar ini tidak dicetak di surat: otomatis diganti QR tanda tangan elektronik berlogo UPITRA dan keterangan jabatan. {data.has_signature ? 'Kosongkan bila tidak ingin mengganti.' : 'Wajib diunggah sebelum permintaan dapat disetujui.'}</div>
          </div>
        </div>
        <button className="btn">Simpan Pengaturan</button>
      </form>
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
          <div className="verify-top">
            <span className="verify-ico ok"><ShieldCheck size={30} aria-hidden /></span>
            <div>
              <span className="badge l-approved">Surat asli</span>
              <h1>Surat rekomendasi terverifikasi</h1>
              <p className="muted small">Surat ini benar diterbitkan oleh {data.issuer}.</p>
            </div>
          </div>
          <div className="verify-number"><span className="small muted">Nomor surat</span><b className="mono">{data.letter_number}</b><span className="small muted">{data.letter_date}</span></div>
          <dl className="kv">
            <dt>Pemohon</dt><dd>{data.requester_name}</dd>
            <dt>Unit / Prodi</dt><dd>{data.department}</dd>
            <dt>Spesifikasi minimum</dt><dd>{data.spec_summary}</dd>
          </dl>
          <div className="verify-sign">
            <FileSignature size={20} aria-hidden />
            <div><span className="small muted">Ditandatangani secara elektronik oleh</span><b>{data.signer_name}</b><span className="small muted">{data.signer_title}</span></div>
          </div>
          <p className="small muted verify-note">Pastikan isi surat yang Anda terima sama dengan data di atas. Bila berbeda, surat tersebut tidak sah.</p>
        </div>
      ) : (
        <div className="card verify-bad">
          <span className="verify-ico bad"><ShieldX size={30} aria-hidden /></span><span className="badge l-rejected">Tidak ditemukan</span>
          <h1 style={{ marginTop: 8 }}>Surat tidak dapat diverifikasi</h1>
          <p>Kode <span className="mono">{code}</span> tidak terdaftar sebagai surat rekomendasi yang disetujui. Hubungi Biro Teknologi Informasi untuk konfirmasi.</p>
        </div>
      )}
    </div>
  )
}
