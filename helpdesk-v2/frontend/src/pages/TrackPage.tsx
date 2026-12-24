import { FormEvent, useState } from 'react'
import { ArrowLeft, CheckCircle2, Mail, MessageSquare, Paperclip, Search, Star } from 'lucide-react'
import { apiFetch, fmtDate, PRIORITY_LABELS, STATUS_LABELS, TYPE_LABELS, TicketBundle, uploadByToken } from '../api/client'
import AttachmentInput from '../components/AttachmentInput'

const PROGRESS = ['Diterima', 'Ditangani', 'Selesai', 'Ditutup']

export default function TrackPage() {
  const [ticketNumber, setTicketNumber] = useState('')
  const [token, setToken] = useState('')
  const [bundle, setBundle] = useState<TicketBundle | null>(null)
  const [error, setError] = useState('')
  const [msg, setMsg] = useState('')
  const [replyBody, setReplyBody] = useState('')
  const [reopenReason, setReopenReason] = useState('')
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [resendEmail, setResendEmail] = useState('')
  const [resendNumber, setResendNumber] = useState('')
  const [resendMsg, setResendMsg] = useState('')

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      const res = await apiFetch<TicketBundle>('/api/track', {
        method: 'POST',
        body: JSON.stringify({ ticket_number: ticketNumber, token }),
      })
      setBundle(res)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal melacak tiket')
    }
  }

  const handleReply = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setMsg('')
    try {
      const res = await apiFetch<TicketBundle>('/api/track/reply', {
        method: 'POST',
        body: JSON.stringify({ ticket_number: ticketNumber, token, body: replyBody }),
      })
      setBundle(res)
      setReplyBody('')
      setMsg('Balasan terkirim.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim balasan')
    }
  }

  const handleUpload = async (files: File[]) => {
    if (files.length === 0) return
    setError('')
    setMsg('')
    try {
      await uploadByToken(ticketNumber, token, files)
      setBundle(await apiFetch<TicketBundle>('/api/track', { method: 'POST', body: JSON.stringify({ ticket_number: ticketNumber, token }) }))
      setMsg('Lampiran tersimpan.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunggah lampiran')
    }
  }

  const handleClose = async () => {
    setError('')
    setMsg('')
    try {
      const res = await apiFetch<TicketBundle>('/api/track/close', {
        method: 'POST',
        body: JSON.stringify({ ticket_number: ticketNumber, token }),
      })
      setBundle(res)
      setMsg('Tiket telah ditutup.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menutup tiket')
    }
  }

  const handleReopen = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setMsg('')
    try {
      const res = await apiFetch<TicketBundle>('/api/track/reopen', {
        method: 'POST',
        body: JSON.stringify({ ticket_number: ticketNumber, token, note: reopenReason || null }),
      })
      setBundle(res)
      setReopenReason('')
      setMsg('Tiket dibuka kembali dan tim IT telah diberi notifikasi.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuka kembali tiket')
    }
  }

  const handleFeedback = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setMsg('')
    try {
      const res = await apiFetch<TicketBundle>('/api/track/feedback', {
        method: 'POST',
        body: JSON.stringify({ ticket_number: ticketNumber, token, rating, comment: comment || null }),
      })
      setBundle(res)
      setMsg('Terima kasih atas penilaian Anda.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim penilaian')
    }
  }

  const handleResend = async (e: FormEvent) => {
    e.preventDefault()
    setResendMsg('')
    try {
      const res = await apiFetch<{ message: string }>('/api/track/resend', {
        method: 'POST',
        body: JSON.stringify({ ticket_number: resendNumber, requester_email: resendEmail }),
      })
      setResendMsg(res.message)
    } catch (err) {
      setResendMsg(err instanceof Error ? err.message : 'Gagal memproses permintaan')
    }
  }

  if (bundle) {
    const t = bundle.ticket
    const canReply = t.status !== 'closed' && t.status !== 'spam'
    const done = t.status === 'resolved' || t.status === 'closed'
    const stage = t.status === 'closed' ? 3 : t.status === 'resolved' ? 2 : t.status === 'open' ? 0 : 1
    return (
      <div className="split">
        <div>
          {error && <div className="alert error" role="alert">{error}</div>}
          {msg && <div className="alert success" role="status">{msg}</div>}
          <button className="back plain" onClick={() => setBundle(null)}><ArrowLeft size={16} aria-hidden />Cari tiket lain</button>
          <div className="card">
            <div className="row between">
              <div>
                <div className="mono small muted">{t.ticket_number}</div>
                <h1 style={{ margin: '4px 0' }}>{t.title}</h1>
              </div>
              <div className="row">
                <span className={`badge s-${t.status}`}>{STATUS_LABELS[t.status] || t.status}</span>
                <span className={`badge p-${t.priority}`}>{PRIORITY_LABELS[t.priority] || t.priority}</span>
              </div>
            </div>
            {t.status !== 'spam' && (
              <ol className="steps" aria-label="Tahap tiket">
                {PROGRESS.map((label, i) => (
                  <li key={label} className={i < stage ? 'done' : i === stage ? 'now' : ''} aria-current={i === stage ? 'step' : undefined}><i>{i < stage || stage === 3 ? <CheckCircle2 size={16} aria-hidden /> : i + 1}</i><span>{label}</span></li>
                ))}
              </ol>
            )}
            <p className="track-desc">{t.description}</p>
            {bundle.attachments.length > 0 && (
              <div className="small files-row">
                <Paperclip size={15} aria-hidden />
                {bundle.attachments.map((a) => (
                  <a key={a.id} href={`/api/files/${a.id}?ticket_number=${encodeURIComponent(ticketNumber)}&token=${encodeURIComponent(token)}`}>{a.original_name}</a>
                ))}
              </div>
            )}
          </div>

          {canReply && (
            <div className="card">
              <AttachmentInput onChange={handleUpload} />
            </div>
          )}

          <div className="card">
            <h2><MessageSquare size={18} aria-hidden />Percakapan</h2>
            {bundle.messages.length === 0 && <p className="muted small">Belum ada balasan.</p>}
            {bundle.messages.map((m) => (
              <div key={m.id} className={`msg ${m.sender_type === 'staff' ? 'staff' : ''}`}>
                <div className="row between small muted">
                  <b>{m.sender_name}</b>
                  <span>{fmtDate(m.created_at)}</span>
                </div>
                <div style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{m.body}</div>
              </div>
            ))}
            {canReply && (
              <form onSubmit={handleReply} style={{ marginTop: 14 }}>
                <div className="field">
                  <label htmlFor="trackpage-1">Kirim Balasan</label>
                  <textarea id="trackpage-1" required minLength={2} value={replyBody} onChange={(e) => setReplyBody(e.target.value)} />
                </div>
                <button className="btn sm">Kirim Balasan</button>
              </form>
            )}
          </div>

          {done && (
            <div className="card">
              <h3>{t.status === 'resolved' ? 'Konfirmasi Perbaikan & Penilaian' : 'Penilaian Layanan'}</h3>
              {t.status === 'resolved' && (
                <div className="row" style={{ marginBottom: 14 }}>
                  <button className="btn sm" onClick={handleClose}>Konfirmasi Selesai &amp; Tutup Tiket</button>
                  <form onSubmit={handleReopen} className="row">
                    <input type="text" placeholder="Alasan belum beres (opsional)" value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} style={{ width: 220 }} />
                    <button className="btn sm ghost">Buka Kembali</button>
                  </form>
                </div>
              )}
              {bundle.feedback ? (
                <p className="small">Penilaian Anda: <b>{bundle.feedback.rating}/5</b> {bundle.feedback.comment && `— ${bundle.feedback.comment}`}</p>
              ) : (
                <form onSubmit={handleFeedback}>
                  <div className="row" style={{ marginBottom: 10 }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button key={n} type="button" className={`star${n <= rating ? ' on' : ''}`} aria-label={`${n} dari 5`} aria-pressed={rating === n} onClick={() => setRating(n)}><Star size={26} aria-hidden /></button>
                    ))}
                  </div>
                  <div className="field"><input type="text" placeholder="Komentar (opsional)" value={comment} onChange={(e) => setComment(e.target.value)} /></div>
                  <button className="btn sm">Kirim Penilaian</button>
                </form>
              )}
            </div>
          )}

          {['open', 'in_progress', 'pending'].includes(t.status) && (
            <div className="card row between">
              <span className="small muted">Kendala sudah teratasi sendiri?</span>
              <button className="btn sm ghost" onClick={handleClose}>Tutup Tiket</button>
            </div>
          )}

        </div>

        <aside className="card">
          <h3>Detail</h3>
          <dl className="kv">
            <dt>Jenis</dt><dd>{TYPE_LABELS[t.ticket_type] ?? t.ticket_type}</dd>
            {bundle.asset && (<><dt>Aset IT</dt><dd>[{bundle.asset.asset_tag}] {bundle.asset.name}</dd></>)}
            <dt>Dibuat</dt><dd>{fmtDate(t.created_at)}</dd>
            <dt>Respons pertama</dt><dd>{fmtDate(t.first_response_at)}</dd>
            <dt>Target selesai</dt><dd>{fmtDate(t.resolution_due_at)}</dd>
          </dl>
          <h3 style={{ marginTop: 20 }}>Riwayat</h3>
          {bundle.events.map((ev) => (
            <div key={ev.id} className="tl small">
              <b>{ev.detail || ev.event}</b>
              <div className="muted">{ev.actor_name} · {fmtDate(ev.created_at)}</div>
            </div>
          ))}
        </aside>
      </div>
    )
  }

  return (
    <div className="narrow">
      <div className="blog-hero compact">
        <span className="chip"><Search size={14} aria-hidden />Lacak Tiket</span>
        <h1>Pantau status tiket Anda</h1>
        <p>Masukkan nomor tiket dan kode lacak yang dikirim ke email Anda.</p>
      </div>
      <div className="card">
        {error && <div className="alert error" role="alert">{error}</div>}
        <form onSubmit={handleLookup}>
          <div className="field">
            <label htmlFor="trackpage-2">Nomor tiket</label>
            <input id="trackpage-2" type="text" required placeholder="UPITRA-2026-00001" value={ticketNumber} onChange={(e) => setTicketNumber(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="trackpage-3">Kode lacak</label>
            <input id="trackpage-3" type="text" required className="mono" value={token} onChange={(e) => setToken(e.target.value)} />
          </div>
          <button className="btn"><Search size={16} aria-hidden />Lihat Tiket</button>
        </form>
      </div>

      <div className="card">
        <h2><Mail size={18} aria-hidden />Lupa kode lacak?</h2><p className="muted small">Kami kirim ulang kode ke email yang dipakai saat membuat tiket.</p>
        {resendMsg && <div className="alert success" role="status">{resendMsg}</div>}
        <form onSubmit={handleResend}>
          <div className="grid g2">
            <div className="field">
              <label htmlFor="trackpage-4">Nomor tiket</label>
              <input id="trackpage-4" type="text" required value={resendNumber} onChange={(e) => setResendNumber(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="trackpage-5">Email pelapor</label>
              <input id="trackpage-5" type="email" required value={resendEmail} onChange={(e) => setResendEmail(e.target.value)} />
            </div>
          </div>
          <button className="btn sm ghost">Kirim Ulang Kode Lacak</button>
        </form>
      </div>
    </div>
  )
}
