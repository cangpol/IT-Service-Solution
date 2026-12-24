import { confirmDelete } from '../dialog'
import { FormEvent, lazy, Suspense, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { FileText, Pencil, Plus, Trash2 } from 'lucide-react'
import { apiFetch } from '../api/client'
import Modal from '../components/Modal'

const RichTextEditor = lazy(() => import('../components/RichTextEditor'))

interface Article {
  id: number
  title: string
  category: string
  excerpt: string
  body: string
  body_format: 'text' | 'html'
  is_published: boolean
}

const EMPTY = { id: null as number | null, title: '', category: '', excerpt: '', body: '', body_format: 'html' as 'text' | 'html', is_published: true }

/** Artikel lama berupa teks polos dibuka di editor sebagai paragraf. */
function textToHtml(text: string) {
  const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return escaped.split(/\n{2,}/).map((para) => `<p>${para.replace(/\n/g, '<br>')}</p>`).join('')
}

export default function AdminKbPage() {
  const qc = useQueryClient()
  const { data: articles } = useQuery<Article[]>({
    queryKey: ['admin-kb'],
    queryFn: () => apiFetch('/api/admin/kb'),
  })
  const [form, setForm] = useState(EMPTY)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }))
  const show = (next: typeof EMPTY) => { setError(''); setForm(next); setOpen(true) }
  const close = () => { setOpen(false); setForm(EMPTY); setError('') }

  const run = async (request: () => Promise<unknown>) => {
    setError('')
    try {
      await request()
      close()
      await qc.invalidateQueries({ queryKey: ['admin-kb'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const handleSave = (e: FormEvent) => {
    e.preventDefault()
    if (!form.body) {
      setError('Isi artikel wajib diisi.')
      return
    }
    run(() => apiFetch('/api/admin/kb', { method: 'POST', body: JSON.stringify(form) }))
  }

  const handleDelete = async (a: Article) => {
    if (!(await confirmDelete(`Artikel "${a.title}" akan dihapus permanen`))) return
    run(() => apiFetch(`/api/admin/kb/${a.id}`, { method: 'DELETE' }))
  }

  return (
    <div>
      <div className="page-head">
        <div><h1>Kelola Blog</h1><p className="muted small">Tulis dan terbitkan artikel untuk halaman Blog Teknis.</p></div>
        <button className="btn" onClick={() => show(EMPTY)}><Plus size={18} aria-hidden />Artikel Baru</button>
      </div>
      {error && !open && <div className="alert error" role="alert">{error}</div>}
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Artikel</th><th>Kategori</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            {articles?.length === 0 && <tr><td colSpan={4}><div className="empty"><i><FileText size={24} aria-hidden /></i><p>Belum ada artikel. Buat artikel pertama Anda.</p></div></td></tr>}
            {articles?.map((a) => (
              <tr key={a.id}>
                <td><b>{a.title}</b><div className="small muted clamp1">{a.excerpt}</div></td>
                <td>{a.category}</td>
                <td><span className={`badge ${a.is_published ? 'l-approved' : ''}`}>{a.is_published ? 'Terbit' : 'Draf'}</span></td>
                <td>
                  <div className="actions">
                    <button className="btn sm ghost" onClick={() => show({ ...a, body: a.body_format === 'html' ? a.body : textToHtml(a.body), body_format: 'html' })}><Pencil size={14} aria-hidden />Ubah</button>
                    <button className="btn sm ghost" aria-label={`Hapus ${a.title}`} onClick={() => handleDelete(a)}><Trash2 size={14} aria-hidden /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && (
        <Modal wide title={form.id ? 'Ubah Artikel' : 'Artikel Baru'} onClose={close}>
          {error && <div className="alert error" role="alert">{error}</div>}
          <form onSubmit={handleSave}>
            <div className="field"><label htmlFor="kb-title">Judul *</label><input id="kb-title" type="text" required maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} /></div>
            <div className="field"><label htmlFor="kb-category">Kategori *</label><input id="kb-category" type="text" required maxLength={100} value={form.category} onChange={(e) => set({ category: e.target.value })} /></div>
            <div className="field"><label htmlFor="kb-excerpt">Ringkasan *</label><input id="kb-excerpt" type="text" required maxLength={300} value={form.excerpt} onChange={(e) => set({ excerpt: e.target.value })} /></div>
            <div className="field">
              <label>Isi *</label>
              <Suspense fallback={<p className="muted">Memuat editor...</p>}>
                <RichTextEditor value={form.body} onChange={(body) => set({ body })} />
              </Suspense>
            </div>
            <div className="field">
              <label className="small"><input type="checkbox" checked={form.is_published} onChange={(e) => set({ is_published: e.target.checked })} style={{ width: 'auto' }} /> Terbitkan</label>
            </div>
            <div className="modal-actions"><button type="button" className="btn ghost" onClick={close}>Batal</button><button className="btn">Simpan</button></div>
          </form>
        </Modal>
      )}
    </div>
  )
}
