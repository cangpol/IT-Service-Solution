import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { ArrowLeft, ArrowRight, BookOpen, Clock, Eye, Search, ThumbsDown, ThumbsUp } from 'lucide-react'
import { apiFetch, KbArticle } from '../api/client'

const date = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }) : '')
const byline = (a: KbArticle) => `${a.author || 'Biro Teknologi Informasi'} · ${date(a.created_at)}`
const minutes = (a: KbArticle) => Math.max(1, Math.round((a.body ?? a.excerpt).replace(/<[^>]*>/g, ' ').split(/\s+/).length / 200))

function PostCard({ a, onOpen, featured }: { a: KbArticle; onOpen: () => void; featured?: boolean }) {
  return (
    <button type="button" className={`bcard${featured ? ' feat' : ''}`} onClick={onOpen}>
      <span className="badge">{a.category}</span>
      <h3>{a.title}</h3>
      <p>{a.excerpt}</p>
      <div className="bmeta"><span>{byline(a)}</span><span className="go">Baca<ArrowRight size={15} aria-hidden /></span></div>
    </button>
  )
}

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
    const more = (list ?? []).filter((x) => x.id !== detail.id).sort((x, y) => Number(y.category === detail.category) - Number(x.category === detail.category)).slice(0, 3)
    return (
      <div className="narrow">
        <button className="back plain" onClick={() => { setSearchParams({}); setVoted(false) }}><ArrowLeft size={16} aria-hidden />Semua artikel</button>
        <article className="card post">
          <span className="badge">{detail.category}</span>
          <h1>{detail.title}</h1>
          <p className="postmeta"><span>{byline(detail)}</span><span><Clock size={14} aria-hidden />{minutes(detail)} menit baca</span><span><Eye size={14} aria-hidden />{detail.views} kali dibaca</span></p>
          {detail.body_format === 'html' ? (
            // Aman: HTML disanitasi server (ammonia) saat artikel disimpan.
            <div className="post-body html" dangerouslySetInnerHTML={{ __html: detail.body ?? '' }} />
          ) : (
            <div className="post-body">{detail.body}</div>
          )}
        </article>
        <div className="card vote">
          <div>
            <b>Apakah artikel ini membantu?</b>
            <div className="small muted">{detail.helpful_yes} pembaca terbantu</div>
          </div>
          {voted ? (
            <span className="small">Terima kasih atas masukan Anda.</span>
          ) : (
            <div className="row">
              <button className="btn sm ghost" onClick={() => handleVote('yes')}><ThumbsUp size={16} aria-hidden />Ya, membantu</button>
              <button className="btn sm ghost" onClick={() => handleVote('no')}><ThumbsDown size={16} aria-hidden />Belum</button>
            </div>
          )}
        </div>
        {more.length > 0 && (
          <>
            <h2 className="dash-title">Artikel lainnya</h2>
            <div className="bgrid one">
              {more.map((a) => <PostCard key={a.id} a={a} onOpen={() => { setSearchParams({ id: String(a.id) }); setVoted(false); window.scrollTo({ top: 0 }) }} />)}
            </div>
          </>
        )}
      </div>
    )
  }

  const categories = [...new Set(list?.map((a) => a.category))]
  const shown = list?.filter((a) => !category || a.category === category) ?? []
  const [first, ...rest] = shown
  const open = (a: KbArticle) => setSearchParams({ id: String(a.id) })

  return (
    <div>
      <div className="blog-hero">
        <span className="chip"><BookOpen size={14} aria-hidden />Blog Teknis</span>
        <h1>Panduan &amp; informasi layanan IT</h1>
        <p>Tips, panduan mandiri, dan kabar layanan dari Biro Teknologi Informasi.</p>
        <label className="search"><Search size={20} aria-hidden /><input type="search" aria-label="Cari artikel" placeholder="Cari artikel, misalnya Wi-Fi, password, printer" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      {categories.length > 1 && (
        <div className="chips" role="group" aria-label="Kategori">
          <button type="button" className={`chip-btn${category === '' ? ' on' : ''}`} aria-pressed={category === ''} onClick={() => setCategory('')}>Semua<b>{list?.length ?? 0}</b></button>
          {categories.map((c) => (
            <button key={c} type="button" className={`chip-btn${category === c ? ' on' : ''}`} aria-pressed={category === c} onClick={() => setCategory(c)}>{c}<b>{list?.filter((a) => a.category === c).length}</b></button>
          ))}
        </div>
      )}
      {list && shown.length === 0 && (
        <div className="card empty"><i><BookOpen size={24} aria-hidden /></i><p>{q ? 'Tidak ada artikel yang cocok dengan pencarian.' : 'Belum ada artikel.'}</p></div>
      )}
      {first && <PostCard a={first} featured onOpen={() => open(first)} />}
      <div className="bgrid">
        {rest.map((a) => <PostCard key={a.id} a={a} onOpen={() => open(a)} />)}
      </div>
    </div>
  )
}
