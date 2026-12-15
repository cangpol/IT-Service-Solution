import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../api/client'

interface Article {
  id: number
  title: string
  category: string
  excerpt: string
  body: string
  is_published: boolean
}

const EMPTY = { id: null as number | null, title: '', category: '', excerpt: '', body: '', is_published: true }

export default function AdminKbPage() {
  const qc = useQueryClient()
  const { data: articles } = useQuery<Article[]>({
    queryKey: ['admin-kb'],
    queryFn: () => apiFetch('/api/admin/kb'),
  })
  const [form, setForm] = useState(EMPTY)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }))

  const run = async (request: () => Promise<unknown>, done: string) => {
    setError('')
    setNotice('')
    try {
      await request()
      setForm(EMPTY)
      setNotice(done)
      await qc.invalidateQueries({ queryKey: ['admin-kb'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const handleSave = (e: FormEvent) => {
    e.preventDefault()
    run(() => apiFetch('/api/admin/kb', { method: 'POST', body: JSON.stringify(form) }), 'Artikel disimpan.')
  }

  const handleDelete = (a: Article) => {
    if (!window.confirm(`Hapus permanen artikel "${a.title}"?`)) return
    run(() => apiFetch(`/api/admin/kb/${a.id}`, { method: 'DELETE' }), 'Artikel dihapus.')
  }

  return (
    <div>
      <h1>Artikel Bantuan</h1>
      {notice && <div className="alert success" role="status">{notice}</div>}
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="split">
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
                      <button className="btn sm ghost" onClick={() => setForm(a)}>Ubah</button>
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
            <div className="field"><label htmlFor="kb-body">Isi *</label><textarea id="kb-body" required maxLength={20000} rows={10} value={form.body} onChange={(e) => set({ body: e.target.value })} /></div>
            <div className="field">
              <label className="small"><input type="checkbox" checked={form.is_published} onChange={(e) => set({ is_published: e.target.checked })} style={{ width: 'auto' }} /> Terbitkan</label>
            </div>
            <div className="row">
              <button className="btn">Simpan</button>
              {form.id && <button type="button" className="btn ghost" onClick={() => setForm(EMPTY)}>Batal</button>}
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
