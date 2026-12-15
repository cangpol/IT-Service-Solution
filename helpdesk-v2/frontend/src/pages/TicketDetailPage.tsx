import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useParams } from 'react-router-dom'
import { apiFetch, apiUpload, fmtDate, PRIORITY_LABELS, STATUS_LABELS, TicketBundle } from '../api/client'
import AttachmentInput from '../components/AttachmentInput'
import { useAuth } from '../context/AuthContext'

export default function TicketDetailPage() {
  const { number } = useParams<{ number: string }>()
  const { user, isStaff, isAdmin } = useAuth()
  const qc = useQueryClient()

  const { data: bundle, isLoading } = useQuery<TicketBundle>({
    queryKey: ['ticket', number],
    queryFn: () => apiFetch<TicketBundle>(`/api/tickets/${number}`),
    enabled: !!number,
  })

  const [replyBody, setReplyBody] = useState('')
  const [isInternal, setIsInternal] = useState(false)
  const [status, setStatus] = useState('')
  const [priority, setPriority] = useState('')
  const [assignedTo, setAssignedTo] = useState('')
  const [problemId, setProblemId] = useState('')
  const [note, setNote] = useState('')
  const [reopenReason, setReopenReason] = useState('')
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [spamReason, setSpamReason] = useState('')
  const [block, setBlock] = useState(false)

  if (isLoading || !bundle) return <p className="muted">Memuat detail tiket...</p>

  const t = bundle.ticket
  const isOwner = user?.id === t.requester_user_id

  const handleReply = async (e: FormEvent) => {
    e.preventDefault()
    setErr('')
    try {
      await apiFetch(`/api/tickets/${t.ticket_number}/reply`, {
        method: 'POST',
        body: JSON.stringify({ body: replyBody, is_internal: isInternal }),
      })
      setReplyBody('')
      setIsInternal(false)
      await qc.invalidateQueries({ queryKey: ['ticket', number] })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal mengirim balasan')
    }
  }

  const handleUpload = async (files: File[]) => {
    if (files.length === 0) return
    setErr('')
    try {
      const form = new FormData()
      files.forEach((f) => form.append('files', f))
      await apiUpload(`/api/tickets/${t.ticket_number}/attachments`, form)
      await qc.invalidateQueries({ queryKey: ['ticket', number] })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal mengunggah lampiran')
    }
  }

  const handleUpdate = async (e: FormEvent) => {
    e.preventDefault()
    setErr('')
    setMsg('')
    try {
      await apiFetch(`/api/tickets/${t.ticket_number}`, {
        method: 'PATCH',
        body: JSON.stringify({
          priority: priority || undefined,
          assigned_to: assignedTo ? Number(assignedTo) : undefined,
          status: status || undefined,
          note: note || undefined,
        }),
      })
      setNote('')
      setStatus('')
      setMsg('Tiket diperbarui.')
      await qc.invalidateQueries({ queryKey: ['ticket', number] })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal memperbarui tiket')
    }
  }

  const handleLinkProblem = async (e: FormEvent) => {
    e.preventDefault()
    await apiFetch(`/api/tickets/${t.ticket_number}/problem`, {
      method: 'POST',
      body: JSON.stringify({ problem_id: problemId ? Number(problemId) : null }),
    })
    setMsg('Tautan Problem diperbarui.')
    await qc.invalidateQueries({ queryKey: ['ticket', number] })
  }

  const handleSpam = async (action: 'clear' | 'spam') => {
    if (action === 'spam' && !window.confirm(block ? 'Tandai spam dan blokir email & IP pelapor?' : 'Tandai laporan ini sebagai spam?')) return
    setErr('')
    setMsg('')
    try {
      await apiFetch(`/api/tickets/${t.ticket_number}/spam`, {
        method: 'POST',
        body: JSON.stringify({ action, reason: spamReason || null, block }),
      })
      setMsg(action === 'spam' ? 'Ditandai spam.' : 'Ditandai sah.')
      await qc.invalidateQueries({ queryKey: ['ticket', number] })
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal meninjau spam')
    }
  }

  const handleApprove = async (decision: 'approved' | 'rejected') => {
    await apiFetch(`/api/tickets/${t.ticket_number}/approve`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    })
    await qc.invalidateQueries({ queryKey: ['ticket', number] })
  }

  const handleClose = async () => {
    await apiFetch(`/api/tickets/${t.ticket_number}/close`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
    await qc.invalidateQueries({ queryKey: ['ticket', number] })
  }

  const handleReopen = async (e: FormEvent) => {
    e.preventDefault()
    await apiFetch(`/api/tickets/${t.ticket_number}/reopen`, {
      method: 'POST',
      body: JSON.stringify({ note: reopenReason || null }),
    })
    setReopenReason('')
    await qc.invalidateQueries({ queryKey: ['ticket', number] })
  }

  const handleFeedback = async (e: FormEvent) => {
    e.preventDefault()
    await apiFetch(`/api/tickets/${t.ticket_number}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ rating, comment: comment || null }),
    })
    await qc.invalidateQueries({ queryKey: ['ticket', number] })
  }

  return (
    <div>
      <p><Link to="/dashboard" className="small">← Semua tiket</Link></p>
      {err && <div className="alert error">{err}</div>}
      {msg && <div className="alert success">{msg}</div>}

      <div className="split">
        <div>
          <div className="card">
            <div className="row between">
              <div>
                <div className="mono small muted">{t.ticket_number}</div>
                <h1 style={{ margin: '4px 0' }}>{t.title}</h1>
              </div>
              <div className="row">
                <span className={`badge s-${t.status}`}>{STATUS_LABELS[t.status] || t.status}</span>
                <span className="badge">{PRIORITY_LABELS[t.priority] || t.priority}</span>
                {isStaff && <span className="badge">SLA: {bundle.sla}</span>}
              </div>
            </div>
            <p style={{ whiteSpace: 'pre-wrap' }}>{t.description}</p>
            {bundle.attachments.length > 0 && (
              <div className="small">
                <b>Lampiran:</b>{' '}
                {bundle.attachments.map((a) => (
                  <a key={a.id} href={`/api/files/${a.id}`} style={{ marginRight: 10 }}>{a.original_name}</a>
                ))}
              </div>
            )}
          </div>

          {t.status !== 'closed' && t.status !== 'spam' && (
            <div className="card">
              <AttachmentInput onChange={handleUpload} />
            </div>
          )}

          <div className="card">
            <h2>Percakapan</h2>
            {bundle.messages.map((m) => (
              <div key={m.id} className={`msg ${m.sender_type === 'staff' ? 'staff' : ''} ${m.is_internal ? 'internal' : ''}`}>
                <div className="row between small muted">
                  <b>{m.sender_name} {m.is_internal && '(Catatan Internal)'}</b>
                  <span>{fmtDate(m.created_at)}</span>
                </div>
                <div style={{ whiteSpace: 'pre-wrap', marginTop: 6 }}>{m.body}</div>
              </div>
            ))}
            {t.status !== 'closed' && (
              <form onSubmit={handleReply} style={{ marginTop: 14 }}>
                <div className="field">
                  <label>Kirim Balasan</label>
                  <textarea required minLength={2} value={replyBody} onChange={(e) => setReplyBody(e.target.value)} />
                </div>
                <div className="row between">
                  {isStaff ? (
                    <label className="small"><input type="checkbox" checked={isInternal} onChange={(e) => setIsInternal(e.target.checked)} /> Catatan internal</label>
                  ) : <span />}
                  <button className="btn sm">Kirim</button>
                </div>
              </form>
            )}
          </div>

          {!isStaff && isOwner && (t.status === 'resolved' || t.status === 'closed') && (
            <div className="card">
              <h3>Konfirmasi Perbaikan &amp; Penilaian</h3>
              {t.status === 'resolved' && (
                <div className="row" style={{ marginBottom: 14 }}>
                  <button className="btn sm" onClick={handleClose}>Konfirmasi Selesai &amp; Tutup Tiket</button>
                  <form onSubmit={handleReopen} className="row">
                    <input type="text" placeholder="Alasan belum beres" value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} style={{ width: 200 }} />
                    <button className="btn sm ghost">Buka Kembali</button>
                  </form>
                </div>
              )}
              {bundle.feedback ? (
                <p className="small">Penilaian Anda: <b>{bundle.feedback.rating}/5</b></p>
              ) : (
                <form onSubmit={handleFeedback}>
                  <div className="row" style={{ marginBottom: 8 }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <label key={n} className="small"><input type="radio" name="rating" checked={rating === n} onChange={() => setRating(n)} /> {n}</label>
                    ))}
                  </div>
                  <div className="field"><input type="text" placeholder="Komentar (opsional)" value={comment} onChange={(e) => setComment(e.target.value)} /></div>
                  <button className="btn sm">Kirim Penilaian</button>
                </form>
              )}
            </div>
          )}
        </div>

        <aside>
          <div className="card">
            <h3>Detail</h3>
            <p className="small"><b>Jenis:</b> {t.ticket_type}</p>
            {t.approval_status !== 'not_required' && <p className="small"><b>Persetujuan:</b> {t.approval_status}</p>}
            {bundle.asset && <p className="small"><b>Aset IT:</b> [{bundle.asset.asset_tag}] {bundle.asset.name}</p>}
            {bundle.problem && <p className="small"><b>Problem:</b> {bundle.problem.problem_number}</p>}
            <p className="small"><b>Pelapor:</b> {t.requester_name}</p>
            <p className="small"><b>Lokasi:</b> {t.location || '-'}</p>
            <p className="small"><b>Dibuat:</b> {fmtDate(t.created_at)}</p>
            <p className="small"><b>Target Selesai:</b> {fmtDate(t.resolution_due_at)}</p>
          </div>

          {isStaff && (
            <>
              <div className="card">
                <h3>Kelola Tiket</h3>
                <form onSubmit={handleUpdate}>
                  <div className="field">
                    <label>Prioritas</label>
                    <select value={priority || t.priority} onChange={(e) => setPriority(e.target.value)}>
                      {Object.entries(PRIORITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label>Ditugaskan ke</label>
                    <select value={assignedTo || (t.assigned_to ? String(t.assigned_to) : '')} onChange={(e) => setAssignedTo(e.target.value)}>
                      <option value="">— pilih teknisi —</option>
                      {bundle.staff_list?.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label>Ubah Status</label>
                    <select value={status} onChange={(e) => setStatus(e.target.value)}>
                      <option value="">{STATUS_LABELS[t.status] || t.status} (saat ini)</option>
                      {bundle.transitions.map((tr) => <option key={tr} value={tr}>{STATUS_LABELS[tr] || tr}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label>Catatan / alasan</label>
                    <input type="text" value={note} onChange={(e) => setNote(e.target.value)} />
                  </div>
                  <button className="btn block">Simpan</button>
                </form>
              </div>

              {t.ticket_type === 'service_request' && t.approval_status === 'pending' && (
                <div className="card">
                  <h3>Persetujuan Layanan</h3>
                  <div className="row">
                    <button className="btn sm" onClick={() => handleApprove('approved')}>Setujui</button>
                    <button className="btn sm ghost" onClick={() => handleApprove('rejected')}>Tolak</button>
                  </div>
                </div>
              )}

              <div className="card">
                <h3>Problem Management (RCA)</h3>
                {bundle.problem?.workaround && (
                  <div className="alert small"><b>Workaround (KEDB):</b> {bundle.problem.workaround}</div>
                )}
                <form onSubmit={handleLinkProblem}>
                  <div className="field">
                    <select value={problemId || (t.problem_id ? String(t.problem_id) : '')} onChange={(e) => setProblemId(e.target.value)}>
                      <option value="">— tidak tertaut —</option>
                      {bundle.problems_list?.map((p) => <option key={p.id} value={p.id}>{p.problem_number} — {p.title}</option>)}
                    </select>
                  </div>
                  <button className="btn sm ghost block">Simpan Tautan Problem</button>
                </form>
              </div>

              <div className="card">
                <h3>Tinjau Spam</h3>
                <div className="field"><input type="text" aria-label="Alasan spam" placeholder="Alasan (opsional)" maxLength={200} value={spamReason} onChange={(e) => setSpamReason(e.target.value)} /></div>
                {isAdmin && <div className="field"><label className="small"><input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} /> Blokir email &amp; IP pelapor</label></div>}
                <div className="row">
                  <button className="btn sm ghost" onClick={() => handleSpam('clear')}>Tandai Sah</button>
                  <button className="btn sm" onClick={() => handleSpam('spam')}>Tandai Spam</button>
                </div>
              </div>
            </>
          )}

          <div className="card">
            <h3>Riwayat</h3>
            {bundle.events.map((ev) => (
              <div key={ev.id} className="small" style={{ marginBottom: 8 }}>
                <b>{ev.detail || ev.event}</b>
                <div className="muted">{ev.actor_name} · {fmtDate(ev.created_at)}</div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  )
}
