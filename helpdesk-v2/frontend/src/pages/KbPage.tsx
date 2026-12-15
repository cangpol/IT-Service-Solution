import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { apiFetch, fmtDate, KbArticle } from '../api/client'

export default function KbPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const selectedId = searchParams.get('id')
  const [q, setQ] = useState('')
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
    await apiFetch(`/api/kb/${selectedId}/vote`, {
      method: 'POST',
      body: JSON.stringify({ helpful }),
    })
    setVoted(true)
  }

  if (selectedId && detail) {
    return (
      <div className="narrow card">
        <button className="btn sm ghost" onClick={() => { setSearchParams({}); setVoted(false) }}>← Semua panduan</button>
        <h1 style={{ marginTop: 12 }}>{detail.title}</h1>
        <p className="small muted">{detail.category} · diperbarui {fmtDate(detail.updated_at)}</p>
        <div style={{ whiteSpace: 'pre-wrap' }}>{detail.body}</div>
        <hr style={{ margin: '20px 0' }} />
        <div className="row between">
          <span className="small muted">Apakah panduan ini membantu? ({detail.helpful_yes} terbantu)</span>
          {voted ? (
            <span className="small">Terima kasih atas masukan Anda.</span>
          ) : (
            <div className="row">
              <button className="btn sm ghost" onClick={() => handleVote('yes')}>Ya, membantu</button>
              <button className="btn sm ghost" onClick={() => handleVote('no')}>Belum</button>
            </div>
          )}
        </div>
      </div>
    )
  }

  return (
    <div>
      <h1>Pusat Bantuan (Knowledge Base)</h1>
      <div className="card">
        <input type="search" placeholder="Cari panduan (misal: Wi-Fi, password, printer)..." value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="grid g2">
        {list?.map((a) => (
          <div key={a.id} className="card" style={{ cursor: 'pointer' }} onClick={() => setSearchParams({ id: String(a.id) })}>
            <span className="badge">{a.category}</span>
            <h3 style={{ margin: '8px 0 4px' }}>{a.title}</h3>
            <p className="small muted" style={{ margin: 0 }}>{a.excerpt}</p>
          </div>
        ))}
      </div>
    </div>
  )
}
