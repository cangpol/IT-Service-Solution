import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { apiFetch, KbArticle } from '../api/client'

const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '')
const byline = (a: KbArticle) => `${a.author || 'Biro Teknologi Informasi'} · ${date(a.created_at)}`

/** Blog informasi teknis (artikel bantuan yang diterbitkan). */
export default function KbPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedId = searchParams.get('id')
  const [q, setQ] = useState(() => searchParams.get('q') ?? '')
  const [category, setCategory] = useState('')
  const [voted, setVoted] = useState(false)

  const { data: list } = useQuery<KbArticle[]>({
    queryKey: ['kb', q],
    queryFn: () => apiFetch<KbArticle[]>(`/api/kb?q=${encodeURIComponent(q)}`),
  })

  const { data: detail } = useQuery<KbArticle>({
    queryKey: ['kb-detail', selectedId],
    queryFn: () => apiFetch<KbArticle>(`/api/kb/${selectedId}`),
    enabled: !!selectedId,
  })

  const handleVote = async (helpful: 'yes' | 'no') => {
    if (!selectedId) return
    await apiFetch(`/api/kb/${selectedId}/vote`, { method: 'POST', body: JSON.stringify({ helpful }) })
    setVoted(true)
  }

  if (selectedId && detail) {
    return (
      <article className="narrow card post">
        <button className="btn sm ghost" onClick={() => { setSearchParams({}); setVoted(false) }}>← Semua artikel</button>
        <span className="badge" style={{ marginTop: 16 }}>{detail.category}</span>
        <h1>{detail.title}</h1>
        <p className="small muted">{byline(detail)} · {detail.views} kali dibaca</p>
        {detail.body_format === 'html' ? (
          // Aman: HTML disanitasi server (ammonia) saat artikel disimpan.
          <div className="post-body html" dangerouslySetInnerHTML={{ __html: detail.body ?? '' }} />
        ) : (
          <div className="post-body">{detail.body}</div>
        )}
        <hr style={{ margin: '20px 0' }} />
        <div className="row between">
          <span className="small muted">Apakah artikel ini membantu? ({detail.helpful_yes} terbantu)</span>
          {voted ? (
            <span className="small">Terima kasih atas masukan Anda.</span>
          ) : (
            <div className="row">
              <button className="btn sm ghost" onClick={() => handleVote('yes')}>Ya, membantu</button>
              <button className="btn sm ghost" onClick={() => handleVote('no')}>Belum</button>
            </div>
          )}
        </div>
      </article>
    )
  }

  const categories = [...new Set(list?.map((a) => a.category))]
  const shown = list?.filter((a) => !category || a.category === category)

  return (
    <div>
      <div className="hero">
        <div>
          <h1>Blog Teknis IT</h1>
          <p>Panduan, tips, dan informasi layanan dari Biro Teknologi Informasi.</p>
        </div>
      </div>
      <div className="card row">
        <input type="search" aria-label="Cari artikel" placeholder="Cari artikel (misal: Wi-Fi, password, printer)..." value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 220 }} />
        <select aria-label="Kategori" style={{ width: 'auto' }} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">Semua kategori</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>
      {shown?.length === 0 && <p className="muted">Belum ada artikel.</p>}
      <div className="grid g3">
        {shown?.map((a) => (
          <button key={a.id} className="card postcard" onClick={() => setSearchParams({ id: String(a.id) })}>
            <span className="badge">{a.category}</span>
            <h3>{a.title}</h3>
            <p>{a.excerpt}</p>
            <small>{byline(a)}</small>
          </button>
        ))}
      </div>
    </div>
  )
}
