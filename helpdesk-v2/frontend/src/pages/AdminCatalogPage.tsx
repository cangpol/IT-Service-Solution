import { confirmDelete } from '../dialog'
import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, PRIORITY_LABELS } from '../api/client'

interface Category { id: number; name: string; description?: string | null; is_active: boolean; needs_approval: boolean }
interface Sla { priority: string; response_minutes: number; resolution_minutes: number }
interface Catalog {
  categories: Category[]
  sla: Sla[]
  announcements: Array<{ id: number; title: string; message: string; severity: string }>
  holidays: Array<{ id: number; holiday_date: string; name: string }>
}

const NEW_CATEGORY = { id: null as number | null, name: '', description: '', is_active: true, needs_approval: false }

function SlaRow({ sla, onSave }: { sla: Sla; onSave: (s: Sla) => void }) {
  const [form, setForm] = useState(sla)
  const input = (key: 'response_minutes' | 'resolution_minutes', label: string) => (
    <input type="number" min={1} aria-label={`${label} ${sla.priority}`} value={form[key]} onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })} style={{ width: 90 }} />
  )
  return (
    <tr>
      <td><b>{PRIORITY_LABELS[sla.priority] ?? sla.priority}</b></td>
      <td>{input('response_minutes', 'Respons')}</td>
      <td>{input('resolution_minutes', 'Penyelesaian')}</td>
      <td><button className="btn sm ghost" onClick={() => onSave(form)}>Simpan</button></td>
    </tr>
  )
}

export default function AdminCatalogPage() {
  const qc = useQueryClient()
  const { data } = useQuery<Catalog>({ queryKey: ['admin-catalog'], queryFn: () => apiFetch('/api/admin/catalog') })
  const [category, setCategory] = useState(NEW_CATEGORY)
  const [ann, setAnn] = useState({ title: '', message: '', severity: 'warning' })
  const [holiday, setHoliday] = useState({ holiday_date: '', name: '' })
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const send = async (path: string, method: string, body?: unknown, done = 'Tersimpan.') => {
    setError('')
    setNotice('')
    try {
      await apiFetch(path, { method, body: body ? JSON.stringify(body) : undefined })
      setNotice(done)
      await qc.invalidateQueries({ queryKey: ['admin-catalog'] })
      return true
    } catch (err) {
      setError((err as Error).message)
      return false
    }
  }

  const remove = async (path: string, label: string) => {
    if (await confirmDelete(`${label} akan dihapus`)) send(path, 'DELETE', undefined, 'Dihapus.')
  }

  const saveCategory = async (e: FormEvent) => {
    e.preventDefault()
    if (await send('/api/admin/categories', 'POST', category)) setCategory(NEW_CATEGORY)
  }

  const addAnnouncement = async (e: FormEvent) => {
    e.preventDefault()
    if (await send('/api/admin/announcements', 'POST', ann)) setAnn({ ...ann, title: '', message: '' })
  }

  const addHoliday = async (e: FormEvent) => {
    e.preventDefault()
    if (await send('/api/admin/holidays', 'POST', holiday)) setHoliday({ holiday_date: '', name: '' })
  }

  return (
    <div>
      <h1>Katalog, SLA, Pengumuman &amp; Hari Libur</h1>
      {notice && <div className="alert success" role="status">{notice}</div>}
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="grid g2">
        <div className="card">
          <h2>Kategori Layanan</h2>
          {data?.categories.map((c) => (
            <div key={c.id} className="row between small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span><b>{c.name}</b> {!c.is_active && <span className="badge">Nonaktif</span>} {c.needs_approval && <span className="badge s-review">Perlu persetujuan</span>}<div className="muted">{c.description || '-'}</div></span>
              <span className="row">
                <button className="btn sm ghost" onClick={() => setCategory({ ...c, description: c.description ?? '' })}>Ubah</button>
                <button className="btn sm ghost" onClick={() => remove(`/api/admin/categories/${c.id}`, `kategori "${c.name}"`)}>Hapus</button>
              </span>
            </div>
          ))}
          <form onSubmit={saveCategory} style={{ marginTop: 12 }}>
            <div className="field"><input type="text" required maxLength={100} aria-label="Nama kategori" placeholder="Nama kategori" value={category.name} onChange={(e) => setCategory({ ...category, name: e.target.value })} /></div>
            <div className="field"><input type="text" maxLength={255} aria-label="Deskripsi kategori" placeholder="Deskripsi" value={category.description} onChange={(e) => setCategory({ ...category, description: e.target.value })} /></div>
            <div className="row">
              <label className="small"><input type="checkbox" checked={category.is_active} onChange={(e) => setCategory({ ...category, is_active: e.target.checked })} /> Aktif</label>
              <label className="small"><input type="checkbox" checked={category.needs_approval} onChange={(e) => setCategory({ ...category, needs_approval: e.target.checked })} /> Perbaikan perlu persetujuan Admin</label>
              <button className="btn sm">{category.id ? 'Simpan perubahan' : 'Tambah'}</button>
              {category.id && <button type="button" className="btn sm ghost" onClick={() => setCategory(NEW_CATEGORY)}>Batal</button>}
            </div>
          </form>
        </div>

        <div className="card">
          <h2>Kebijakan SLA (menit jam kerja)</h2>
          <table>
            <thead><tr><th>Prioritas</th><th>Respons</th><th>Penyelesaian</th><th></th></tr></thead>
            <tbody>
              {data?.sla.map((s) => <SlaRow key={s.priority} sla={s} onSave={(v) => send('/api/admin/sla', 'POST', v)} />)}
            </tbody>
          </table>
          <p className="small muted">Berlaku untuk tiket baru.</p>
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>Pengumuman Layanan / Gangguan Massal</h2>
          {data?.announcements.map((a) => (
            <div key={a.id} className="row between small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <div><b>{a.title}</b> ({a.severity})<div className="muted">{a.message}</div></div>
              <button className="btn sm ghost" onClick={() => remove(`/api/admin/announcements/${a.id}`, `pengumuman "${a.title}"`)}>Hapus</button>
            </div>
          ))}
          <form onSubmit={addAnnouncement} style={{ marginTop: 12 }}>
            <div className="field"><input type="text" required aria-label="Judul pengumuman" placeholder="Judul pengumuman" value={ann.title} onChange={(e) => setAnn({ ...ann, title: e.target.value })} /></div>
            <div className="field"><select aria-label="Tingkat" value={ann.severity} onChange={(e) => setAnn({ ...ann, severity: e.target.value })}><option value="info">Info</option><option value="warning">Peringatan</option><option value="critical">Kritis</option></select></div>
            <div className="field"><textarea required aria-label="Pesan" placeholder="Pesan..." value={ann.message} onChange={(e) => setAnn({ ...ann, message: e.target.value })} /></div>
            <button className="btn sm">Terbitkan</button>
          </form>
        </div>

        <div className="card">
          <h2>Kalender Hari Libur Nasional</h2>
          {data?.holidays.map((h) => (
            <div key={h.id} className="row between small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span><b className="mono">{h.holiday_date}</b> — {h.name}</span>
              <button className="btn sm ghost" onClick={() => remove(`/api/admin/holidays/${h.id}`, `hari libur ${h.name}`)}>Hapus</button>
            </div>
          ))}
          <form onSubmit={addHoliday} className="row" style={{ marginTop: 12 }}>
            <input type="date" required aria-label="Tanggal libur" value={holiday.holiday_date} onChange={(e) => setHoliday({ ...holiday, holiday_date: e.target.value })} />
            <input type="text" required aria-label="Nama hari libur" placeholder="Nama hari libur" value={holiday.name} onChange={(e) => setHoliday({ ...holiday, name: e.target.value })} style={{ flex: 1 }} />
            <button className="btn sm">Tambah</button>
          </form>
        </div>
      </div>
    </div>
  )
}
