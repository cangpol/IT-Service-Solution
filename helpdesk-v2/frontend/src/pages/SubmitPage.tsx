import { BookOpen, CheckCircle2, Copy, Lightbulb, Send, Ticket } from 'lucide-react'
import { FormEvent, useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useSearchParams } from 'react-router-dom'
import { apiFetch, HomeData, KbArticle, uploadByToken } from '../api/client'
import Announcements from '../components/Announcements'
import AttachmentInput from '../components/AttachmentInput'
import Suggestions from '../components/Suggestions'
import { useAuth } from '../context/AuthContext'

export default function SubmitPage() {
  const { user } = useAuth()
  const [reporterType, setReporterType] = useState('umum')
  const { data: home } = useQuery<HomeData>({
    queryKey: ['home'],
    queryFn: () => apiFetch<HomeData>('/api/home'),
  })

  const [formAt] = useState(() => Math.floor(Date.now() / 1000))
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [searchParams] = useSearchParams()
  const [categoryId, setCategoryId] = useState(() => searchParams.get('kategori') ?? '')
  const [ticketType, setTicketType] = useState('incident')
  const [urgency, setUrgency] = useState('medium')
  const [assetId, setAssetId] = useState('')
  const [location, setLocation] = useState('')
  const [reqName, setReqName] = useState('')
  const [reqEmail, setReqEmail] = useState('')
  const [reqIdent, setReqIdent] = useState('')
  const [reqPhone, setReqPhone] = useState('')
  const [privacyConsent, setPrivacyConsent] = useState(false)
  const [suggestions, setSuggestions] = useState<KbArticle[]>([])
  const [error, setError] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [uploadError, setUploadError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [created, setCreated] = useState<{ ticket_number: string; token: string } | null>(null)

  useEffect(() => {
    if (title.trim().length < 3) {
      setSuggestions([])
      return
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<KbArticle[]>(`/api/kb/suggest?q=${encodeURIComponent(title.trim())}`)
        setSuggestions(res)
      } catch {
        setSuggestions([])
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [title])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const result = await apiFetch<{ ticket_number: string; token: string }>('/api/submit', {
        method: 'POST',
        body: JSON.stringify({
          title,
          description,
          category_id: Number(categoryId),
          ticket_type: ticketType,
          urgency,
          asset_id: assetId ? Number(assetId) : null,
          location: location || null,
          reporter_type: reporterType,
          requester_name: user ? null : reqName,
          requester_email: user ? null : reqEmail,
          requester_identifier: reqIdent || null,
          requester_phone: reqPhone || null,
          privacy_consent: privacyConsent,
          filled_seconds: Math.floor(Date.now() / 1000) - formAt,
        }),
      })
      if (files.length > 0) {
        // Tiket sudah tersimpan: kegagalan lampiran tidak boleh menyembunyikan kode lacak.
        try {
          await uploadByToken(result.ticket_number, result.token, files)
        } catch (err) {
          setUploadError(err instanceof Error ? err.message : 'Lampiran gagal diunggah')
        }
      }
      setCreated(result)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim tiket')
    } finally {
      setSubmitting(false)
    }
  }

  if (created) {
    const copy = (text: string) => navigator.clipboard?.writeText(text)
    return (
      <div className="narrow card done-card">
        <span className="verify-ico ok"><CheckCircle2 size={32} aria-hidden /></span>
        <h1>Tiket Anda sudah kami terima</h1>
        <p className="muted">Tim IT akan menindaklanjuti sesuai prioritas. Simpan dua data di bawah untuk memantau tiket.</p>
        <div className="code-box">
          <span className="small muted">Nomor tiket</span>
          <b className="mono">{created.ticket_number}</b>
          <button type="button" className="btn sm ghost" onClick={() => copy(created.ticket_number)}><Copy size={14} aria-hidden />Salin</button>
        </div>
        <div className="code-box secret">
          <span className="small muted">Kode lacak (rahasia)</span>
          <b className="mono">{created.token}</b>
          <button type="button" className="btn sm ghost" onClick={() => copy(created.token)}><Copy size={14} aria-hidden />Salin</button>
        </div>
        {uploadError && <div className="alert error" role="alert">Lampiran tidak tersimpan: {uploadError} Coba lagi lewat Lacak Tiket.</div>}
        <p className="small muted">Kode lacak hanya ditampilkan sekali dan diperlukan untuk memantau tiket tanpa login.</p>
        <Link to="/track" className="btn"><Ticket size={16} aria-hidden />Lacak Tiket Sekarang</Link>
      </div>
    )
  }

  return (
    <div className="split">
      <div className="card">
        <div className="blog-hero compact in-card"><span className="chip"><Send size={14} aria-hidden />Layanan IT</span><h1>Buat Tiket Pengaduan</h1><p>Ceritakan kendala Anda. Tim IT akan menindaklanjuti sesuai prioritas.</p></div>
        <Announcements items={home?.announcements} />
        <Suggestions />
        {error && <div className="alert error" role="alert">{error}</div>}
        {user && <div className="alert">Dikirim sebagai <b>{user.full_name}</b> ({user.email}).</div>}
        <form onSubmit={handleSubmit}>
          <fieldset className="grp"><legend>Data pelapor</legend>
          {!user && (
            <div className="grid g2">
              <div className="field">
                <label htmlFor="submitpage-1">Nama lengkap *</label>
                <input id="submitpage-1" type="text" required minLength={3} value={reqName} onChange={(e) => setReqName(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="submitpage-2">Email *</label>
                <input id="submitpage-2" type="email" required value={reqEmail} onChange={(e) => setReqEmail(e.target.value)} />
              </div>
            </div>
          )}
          {!user && (
            <div className="field">
              <label htmlFor="reporter_type">Anda melapor sebagai</label>
              <select id="reporter_type" value={reporterType} onChange={(e) => setReporterType(e.target.value)}>
                <option value="umum">Mahasiswa / Tamu</option>
                <option value="dosen">Dosen / Tenaga Kependidikan</option>
              </select>
            </div>
          )}
          <div className="grid g2">
            <div className="field">
              <label htmlFor="submitpage-3">NIM / NIP</label>
              <input id="submitpage-3" type="text" value={reqIdent} onChange={(e) => setReqIdent(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="submitpage-4">No. Telepon / WhatsApp</label>
              <input id="submitpage-4" type="tel" value={reqPhone} onChange={(e) => setReqPhone(e.target.value)} />
            </div>
          </div>
          </fieldset>
          <fieldset className="grp"><legend>Detail kendala</legend>
          <div className="grid g2">
            <div className="field">
              <label htmlFor="submitpage-5">Kategori *</label>
              <select id="submitpage-5" required value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
                <option value="">Pilih kategori…</option>
                {home?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="submitpage-6">Lokasi</label>
              <input id="submitpage-6" type="text" list="lokasi-kampus" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Gedung / Ruang" />
            </div>
          </div>
          {home?.assets && home.assets.length > 0 && (
            <div className="field">
              <label htmlFor="submitpage-7">Perangkat / Aset IT (opsional)</label>
              <select id="submitpage-7" value={assetId} onChange={(e) => setAssetId(e.target.value)}>
                <option value="">— tidak spesifik —</option>
                {home.assets.map((a) => (
                  <option key={a.id} value={a.id}>[{a.asset_tag}] {a.name} — {a.location}</option>
                ))}
              </select>
            </div>
          )}
          <div className="grid g2">
            <div className="field">
              <label htmlFor="submitpage-8">Jenis Laporan</label>
              <select id="submitpage-8" value={ticketType} onChange={(e) => setTicketType(e.target.value)}>
                <option value="incident">Insiden / Gangguan</option>
                <option value="service_request">Permintaan Layanan</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="submitpage-9">Tingkat Urgensi</label>
              <select id="submitpage-9" value={urgency} onChange={(e) => setUrgency(e.target.value)}>
                <option value="low">Rendah</option>
                <option value="medium">Sedang</option>
                <option value="high">Tinggi</option>
              </select>
            </div>
          </div>
          </fieldset>
          <fieldset className="grp"><legend>Uraian</legend>
          <div className="field">
            <label htmlFor="submitpage-10">Judul masalah *</label>
            <input id="submitpage-10" type="text" list="contoh-kendala" required minLength={5} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Contoh: Wifi lemot di Gedung A" />
            {suggestions.length > 0 && (
              <div className="small muted" style={{ marginTop: 6 }}>
                Panduan terkait:{' '}
                {suggestions.map((s, i) => (
                  <span key={s.id}>{i > 0 && ' · '}<Link to={`/blog?id=${s.id}`}>{s.title}</Link></span>
                ))}
              </div>
            )}
          </div>
          <div className="field">
            <label htmlFor="submitpage-11">Uraian masalah *</label>
            <textarea id="submitpage-11" required minLength={10} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <AttachmentInput files={files} onChange={setFiles} />
          </fieldset>
          <div className="field">
            <label className="consent" style={{ fontWeight: 400 }}>
              <input type="checkbox" checked={privacyConsent} onChange={(e) => setPrivacyConsent(e.target.checked)} required style={{ width: 'auto', marginTop: 3 }} />
              <span>Saya menyetujui data pribadi saya diproses oleh Biro IT UPITRA untuk penanganan tiket sesuai ketentuan UU Pelindungan Data Pribadi. Alamat IP dan jenis perangkat ikut dicatat untuk mencegah penyalahgunaan.</span>
            </label>
          </div>
          <button className="btn lg" disabled={submitting}><Send size={16} aria-hidden />{submitting ? 'Mengirim...' : 'Kirim Tiket'}</button>
        </form>
      </div>
      <aside className="side-stack">
      <div className="card">
        <h3><Lightbulb size={18} aria-hidden />Tips laporan cepat</h3>
        <ul className="tips">
          <li>Tulis judul yang spesifik, sebut lokasi.</li>
          <li>Jelaskan sejak kapan dan apa yang sudah dicoba.</li>
          <li>Lampirkan foto atau tangkapan layar.</li>
        </ul>
      </div>
      <div className="card">
        <h3><BookOpen size={18} aria-hidden />Panduan Populer</h3>
        {home && home.articles.length === 0 && <p className="small muted">Belum ada panduan.</p>}
        {home?.articles.map((a) => (
          <p key={a.id} className="small guide"><Link to={`/blog?id=${a.id}`}>{a.title}</Link></p>
        ))}
      </div>
      </aside>
    </div>
  )
}
