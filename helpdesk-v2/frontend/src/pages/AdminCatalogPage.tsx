import { confirmDelete } from '../dialog'
import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Clock, Megaphone, Pencil, Plus, Tags, Trash2 } from 'lucide-react'
import { apiFetch, PRIORITY_LABELS } from '../api/client'
import Modal from '../components/Modal'

interface Category { id: number; name: string; description?: string | null; is_active: boolean; needs_approval: boolean }
interface Sla { priority: string; response_minutes: number; resolution_minutes: number }
interface Catalog {
  categories: Category[]
  sla: Sla[]
  announcements: Array<{ id: number; title: string; message: string; severity: string }>
  holidays: Array<{ id: number; holiday_date: string; name: string }>
}

const NEW_CATEGORY = { id: null as number | null, name: '', description: '', is_active: true, needs_approval: false }

const span = (m: number) => (m >= 60 ? `${+(m / 60).toFixed(1)} jam` : `${m} menit`)
const SEVERITY: Record<string, string> = { info: 'Info', warning: 'Peringatan', critical: 'Kritis' }
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

function SlaCard({ sla, onSave }: { sla: Sla; onSave: (s: Sla) => void }) {
  const [form, setForm] = useState(sla)
  const dirty = form.response_minutes !== sla.response_minutes || form.resolution_minutes !== sla.resolution_minutes
  const input = (key: 'response_minutes' | 'resolution_minutes', label: string) => (
    <label className="sla-in">
      <span>{label}</span>
      <input type="number" min={1} value={form[key]} onChange={(e) => setForm({ ...form, [key]: Number(e.target.value) })} />
      <small className="muted">menit · {span(form[key])}</small>
    </label>
  )
  return (
    <div className="sla-card">
      <span className={`badge p-${sla.priority}`}>{PRIORITY_LABELS[sla.priority] ?? sla.priority}</span>
      {input('response_minutes', 'Respons')}
      {input('resolution_minutes', 'Penyelesaian')}
      <button className="btn sm" disabled={!dirty} onClick={() => onSave(form)}>Simpan</button>
    </div>
  )
}

type Open = null | 'category' | 'announcement' | 'holiday'

export default function AdminCatalogPage() {
  const qc = useQueryClient()
  const { data } = useQuery<Catalog>({ queryKey: ['admin-catalog'], queryFn: () => apiFetch('/api/admin/catalog') })
  const [open, setOpen] = useState<Open>(null)
  const [category, setCategory] = useState(NEW_CATEGORY)
  const NEW_ANN = { title: '', message: '', severity: 'warning' }
  const [ann, setAnn] = useState(NEW_ANN)
  const [holiday, setHoliday] = useState({ holiday_date: '', name: '' })
  const [error, setError] = useState('')

  const send = async (path: string, method: string, body?: unknown) => {
    setError('')
    try {
      await apiFetch(path, { method, body: body ? JSON.stringify(body) : undefined })
      await qc.invalidateQueries({ queryKey: ['admin-catalog'] })
      return true
    } catch (err) {
      setError((err as Error).message)
      return false
    }
  }

  const show = (which: Exclude<Open, null>) => { setError(''); setOpen(which) }
  const close = () => { setOpen(null); setError(''); setCategory(NEW_CATEGORY); setAnn(NEW_ANN); setHoliday({ holiday_date: '', name: '' }) }

  const remove = async (path: string, label: string) => {
    if (await confirmDelete(`${label} akan dihapus`)) send(path, 'DELETE')
  }

  const saveCategory = async (e: FormEvent) => {
    e.preventDefault()
    if (await send('/api/admin/categories', 'POST', category)) close()
  }

  const addAnnouncement = async (e: FormEvent) => {
    e.preventDefault()
    if (await send('/api/admin/announcements', 'POST', ann)) close()
  }

  const addHoliday = async (e: FormEvent) => {
    e.preventDefault()
    if (await send('/api/admin/holidays', 'POST', holiday)) close()
  }

  return (
    <div>
      <div className="page-head"><div><h1>Kategori &amp; SLA</h1><p className="muted small">Atur kategori layanan, target waktu SLA, pengumuman, dan hari libur.</p></div></div>
      {error && !open && <div className="alert error" role="alert">{error}</div>}

      <div className="card">
        <div className="card-head"><h2><Clock size={18} aria-hidden />Kebijakan SLA</h2><span className="small muted">Menit jam kerja · berlaku untuk tiket baru</span></div>
        <div className="sla-grid">
          {data?.sla.map((s) => <SlaCard key={s.priority} sla={s} onSave={(v) => send('/api/admin/sla', 'POST', v)} />)}
        </div>
      </div>

      <div className="card">
        <div className="card-head"><h2><Tags size={18} aria-hidden />Kategori Layanan</h2><button className="btn sm" onClick={() => { setCategory(NEW_CATEGORY); show('category') }}><Plus size={16} aria-hidden />Tambah</button></div>
        {data?.categories.length === 0 && <p className="muted small">Belum ada kategori.</p>}
        <div className="cat-grid">
          {data?.categories.map((c) => (
            <div key={c.id} className={`cat${c.is_active ? '' : ' off'}`}>
              <div>
                <b>{c.name}</b>
                <div className="muted small">{c.description || 'Tanpa deskripsi'}</div>
                <div className="chips-row">
                  {!c.is_active && <span className="badge">Nonaktif</span>}
                  {c.needs_approval && <span className="badge s-review">Perlu persetujuan</span>}
                </div>
              </div>
              <span className="actions">
                <button className="btn sm ghost" aria-label={`Ubah ${c.name}`} onClick={() => { setCategory({ ...c, description: c.description ?? '' }); show('category') }}><Pencil size={14} aria-hidden /></button>
                <button className="btn sm ghost" aria-label={`Hapus ${c.name}`} onClick={() => remove(`/api/admin/categories/${c.id}`, `kategori "${c.name}"`)}><Trash2 size={14} aria-hidden /></button>
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <div className="card-head"><h2><Megaphone size={18} aria-hidden />Pengumuman Layanan</h2><button className="btn sm" onClick={() => show('announcement')}><Plus size={16} aria-hidden />Tambah</button></div>
          {data?.announcements.length === 0 && <p className="muted small">Belum ada pengumuman.</p>}
          {data?.announcements.map((a) => (
            <div key={a.id} className={`list-row ann sev-${a.severity}`}>
              <div><b>{a.title}</b> <span className="badge">{SEVERITY[a.severity] ?? a.severity}</span><div className="muted small">{a.message}</div></div>
              <button className="btn sm ghost" aria-label={`Hapus ${a.title}`} onClick={() => remove(`/api/admin/announcements/${a.id}`, `pengumuman "${a.title}"`)}><Trash2 size={14} aria-hidden /></button>
            </div>
          ))}
        </div>

        <div className="card">
          <div className="card-head"><h2><CalendarDays size={18} aria-hidden />Hari Libur Nasional</h2><button className="btn sm" onClick={() => show('holiday')}><Plus size={16} aria-hidden />Tambah</button></div>
          {data?.holidays.length === 0 && <p className="muted small">Belum ada hari libur.</p>}
          {data?.holidays.map((h) => {
            const d = new Date(h.holiday_date + 'T00:00:00')
            return (
              <div key={h.id} className="list-row">
                <span className="hol"><i><b>{d.getDate()}</b>{MONTHS[d.getMonth()]}</i><span>{h.name}<small className="muted"> {d.getFullYear()}</small></span></span>
                <button className="btn sm ghost" aria-label={`Hapus ${h.name}`} onClick={() => remove(`/api/admin/holidays/${h.id}`, `hari libur ${h.name}`)}><Trash2 size={14} aria-hidden /></button>
              </div>
            )
          })}
        </div>
      </div>

      {open === 'category' && (
        <Modal title={category.id ? 'Ubah Kategori' : 'Tambah Kategori'} onClose={close}>
          {error && <div className="alert error" role="alert">{error}</div>}
          <form onSubmit={saveCategory}>
            <div className="field"><label htmlFor="cat-name">Nama kategori *</label><input id="cat-name" type="text" required maxLength={100} value={category.name} onChange={(e) => setCategory({ ...category, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="cat-desc">Deskripsi</label><input id="cat-desc" type="text" maxLength={255} value={category.description} onChange={(e) => setCategory({ ...category, description: e.target.value })} /></div>
            <div className="field"><label className="small"><input type="checkbox" checked={category.is_active} onChange={(e) => setCategory({ ...category, is_active: e.target.checked })} /> Aktif</label></div>
            <div className="field"><label className="small"><input type="checkbox" checked={category.needs_approval} onChange={(e) => setCategory({ ...category, needs_approval: e.target.checked })} /> Perbaikan perlu persetujuan Admin</label></div>
            <div className="modal-actions"><button type="button" className="btn ghost" onClick={close}>Batal</button><button className="btn">Simpan</button></div>
          </form>
        </Modal>
      )}
      {open === 'announcement' && (
        <Modal title="Terbitkan Pengumuman" onClose={close}>
          {error && <div className="alert error" role="alert">{error}</div>}
          <form onSubmit={addAnnouncement}>
            <div className="field"><label htmlFor="ann-title">Judul *</label><input id="ann-title" type="text" required value={ann.title} onChange={(e) => setAnn({ ...ann, title: e.target.value })} /></div>
            <div className="field"><label htmlFor="ann-sev">Tingkat</label><select id="ann-sev" value={ann.severity} onChange={(e) => setAnn({ ...ann, severity: e.target.value })}><option value="info">Info</option><option value="warning">Peringatan</option><option value="critical">Kritis</option></select></div>
            <div className="field"><label htmlFor="ann-msg">Pesan *</label><textarea id="ann-msg" rows={4} required value={ann.message} onChange={(e) => setAnn({ ...ann, message: e.target.value })} /></div>
            <div className="modal-actions"><button type="button" className="btn ghost" onClick={close}>Batal</button><button className="btn">Terbitkan</button></div>
          </form>
        </Modal>
      )}
      {open === 'holiday' && (
        <Modal title="Tambah Hari Libur" onClose={close}>
          {error && <div className="alert error" role="alert">{error}</div>}
          <form onSubmit={addHoliday}>
            <div className="field"><label htmlFor="hol-date">Tanggal *</label><input id="hol-date" type="date" required value={holiday.holiday_date} onChange={(e) => setHoliday({ ...holiday, holiday_date: e.target.value })} /></div>
            <div className="field"><label htmlFor="hol-name">Nama hari libur *</label><input id="hol-name" type="text" required value={holiday.name} onChange={(e) => setHoliday({ ...holiday, name: e.target.value })} /></div>
            <div className="modal-actions"><button type="button" className="btn ghost" onClick={close}>Batal</button><button className="btn">Tambah</button></div>
          </form>
        </Modal>
      )}
    </div>
  )
}
