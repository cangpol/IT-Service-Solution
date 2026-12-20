import { confirmDelete } from '../dialog'
import { FormEvent, lazy, Suspense, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../api/client'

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
  // Editor hanya membaca isi saat mount; naikkan kunci ini untuk memuat ulang.
  const [editorKey, setEditorKey] = useState(0)
  const open = (next: typeof EMPTY) => {
    setForm(next)
    setEditorKey((k) => k + 1)
  }
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }))

  const run = async (request: () => Promise<unknown>, done: string) => {
    setError('')
    setNotice('')
    try {
      await request()
      open(EMPTY)
      setNotice(done)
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
    run(() => apiFetch('/api/admin/kb', { method: 'POST', body: JSON.stringify(form) }), 'Artikel disimpan.')
  }

  const handleDelete = async (a: Article) => {
    if (!(await confirmDelete(`Artikel "${a.title}" akan dihapus permanen`))) return
    run(() => apiFetch(`/api/admin/kb/${a.id}`, { method: 'DELETE' }), 'Artikel dihapus.')
  }

  return (
    <div>
      <h1>Kelola Blog</h1>
      {notice && <div className="alert success" role="status">{notice}</div>}
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="kb-admin">
        <div className="card">
          <table>
            <thead><tr><th>Judul</th><th>Kategori</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              {articles?.map((a) => (
                <tr key={a.id}>
                  <td>{a.title}</td>
                  <td>{a.category}</td>
                  <td>{a.is_published ? 'Terbit' : 'Draf'}</td>
                  <td>
                    <div className="row">
                      <button className="btn sm ghost" onClick={() => open({ ...a, body: a.body_format === 'html' ? a.body : textToHtml(a.body), body_format: 'html' })}>Ubah</button>
                      <button className="btn sm ghost" onClick={() => handleDelete(a)}>Hapus</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>{form.id ? 'Ubah Artikel' : 'Artikel Baru'}</h2>
          <form onSubmit={handleSave}>
            <div className="field"><label htmlFor="kb-title">Judul *</label><input id="kb-title" type="text" required maxLength={200} value={form.title} onChange={(e) => set({ title: e.target.value })} /></div>
            <div className="field"><label htmlFor="kb-category">Kategori *</label><input id="kb-category" type="text" required maxLength={100} value={form.category} onChange={(e) => set({ category: e.target.value })} /></div>
            <div className="field"><label htmlFor="kb-excerpt">Ringkasan *</label><input id="kb-excerpt" type="text" required maxLength={300} value={form.excerpt} onChange={(e) => set({ excerpt: e.target.value })} /></div>
            <div className="field">
              <label>Isi *</label>
              <Suspense fallback={<p className="muted">Memuat editor...</p>}>
                <RichTextEditor key={editorKey} value={form.body} onChange={(body) => set({ body })} />
              </Suspense>
            </div>
            <div className="field">
              <label className="small"><input type="checkbox" checked={form.is_published} onChange={(e) => set({ is_published: e.target.checked })} style={{ width: 'auto' }} /> Terbitkan</label>
            </div>
            <div className="row">
              <button className="btn">Simpan</button>
              {form.id && <button type="button" className="btn ghost" onClick={() => open(EMPTY)}>Batal</button>}
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
