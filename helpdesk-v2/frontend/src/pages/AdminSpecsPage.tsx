import { confirmDelete } from '../dialog'
import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Cpu, HardDrive, Laptop, MemoryStick, Monitor, Pencil, Plus, Trash2, Wallet } from 'lucide-react'
import { apiFetch, LaptopSpec } from '../api/client'
import Modal from '../components/Modal'

const EMPTY = { id: null as number | null, name: '', cpu: '', ram: '', storage: '', display: '', gpu: '', os: '', other: '', budget: '', is_active: true }
type Field = 'name' | 'cpu' | 'ram' | 'storage' | 'display' | 'gpu' | 'os'
const FIELDS: Array<[Field, string, number]> = [
  ['name', 'Nama paket', 100],
  ['cpu', 'Prosesor', 160],
  ['ram', 'RAM', 80],
  ['storage', 'Penyimpanan', 80],
  ['display', 'Layar', 120],
  ['gpu', 'Grafis', 120],
  ['os', 'Sistem operasi', 120],
]

/** Master data pilihan spesifikasi yang dipakai Admin saat memutuskan permintaan laptop. */
export default function AdminSpecsPage() {
  const qc = useQueryClient()
  const { data: specs } = useQuery<LaptopSpec[]>({ queryKey: ['laptop-specs'], queryFn: () => apiFetch('/api/admin/laptop-specs') })
  const [form, setForm] = useState(EMPTY)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')

  const run = async (request: () => Promise<unknown>) => {
    setError('')
    try {
      await request()
      setForm(EMPTY)
      setOpen(false)
      await qc.invalidateQueries({ queryKey: ['laptop-specs'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const save = (e: FormEvent) => {
    e.preventDefault()
    const body = { ...form, budget: form.budget ? Number(form.budget) : null }
    run(() => apiFetch('/api/admin/laptop-specs', { method: 'POST', body: JSON.stringify(body) }))
  }

  const remove = async (s: LaptopSpec) => {
    if (await confirmDelete(`Spesifikasi "${s.name}" akan dihapus`, 'Permintaan lama tidak berubah.')) {
      run(() => apiFetch(`/api/admin/laptop-specs/${s.id}`, { method: 'DELETE' }))
    }
  }

  const close = () => { setOpen(false); setForm(EMPTY); setError('') }
  const edit = (s: LaptopSpec) => { setError(''); setOpen(true); setForm({ ...s, gpu: s.gpu ?? '', other: s.other ?? '', budget: s.budget != null ? String(s.budget) : '' }) }

  return (
    <div>
      <div className="page-head">
        <div><h1>Spesifikasi Laptop</h1><p className="muted small">Paket pilihan Admin saat memutuskan permintaan laptop.</p></div>
        <button className="btn" onClick={() => { setForm(EMPTY); setError(''); setOpen(true) }}><Plus size={18} aria-hidden />Tambah Spesifikasi</button>
      </div>
      {error && !open && <div className="alert error" role="alert">{error}</div>}
      {specs && specs.length === 0 && (
        <div className="card empty"><i><Laptop size={24} aria-hidden /></i><p>Belum ada spesifikasi. Tambahkan paket pertama untuk dipilih Admin.</p></div>
      )}
      <div className="spec-grid">
        {specs?.map((s) => (
          <article key={s.id} className={`card spec${s.is_active ? '' : ' off'}`}>
            <header>
              <h3>{s.name}</h3>
              <span className={`badge${s.is_active ? ' ok' : ''}`}>{s.is_active ? 'Aktif' : 'Nonaktif'}</span>
            </header>
            <ul>
              <li><Cpu size={16} aria-hidden /><span>{s.cpu}</span></li>
              <li><MemoryStick size={16} aria-hidden /><span>{s.ram}</span></li>
              <li><HardDrive size={16} aria-hidden /><span>{s.storage}</span></li>
              <li><Monitor size={16} aria-hidden /><span>{s.display}{s.gpu ? ` · ${s.gpu}` : ''}</span></li>
              <li><Laptop size={16} aria-hidden /><span>{s.os}</span></li>
            </ul>
            {s.other && <p className="small muted">{s.other}</p>}
            <footer>
              <span className="budget"><Wallet size={15} aria-hidden />{s.budget != null ? `Rp ${s.budget.toLocaleString('id-ID')}` : 'Tanpa anggaran'}</span>
              <span className="actions">
                <button className="btn sm ghost" onClick={() => edit(s)}><Pencil size={14} aria-hidden />Ubah</button>
                <button className="btn sm ghost" onClick={() => remove(s)} aria-label={`Hapus ${s.name}`}><Trash2 size={14} aria-hidden />Hapus</button>
              </span>
            </footer>
          </article>
        ))}
      </div>
      {open && (
        <Modal title={form.id ? 'Ubah Spesifikasi' : 'Tambah Spesifikasi'} onClose={close}>
          {error && <div className="alert error" role="alert">{error}</div>}
          <form onSubmit={save} className="spec-form">
            {FIELDS.map(([key, label, max]) => (
              <div key={key} className={`field${key === 'name' ? ' wide' : ''}`}>
                <label htmlFor={key}>{label}{key !== 'gpu' && ' *'}</label>
                <input id={key} type="text" required={key !== 'gpu'} maxLength={max} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              </div>
            ))}
            <div className="field wide"><label htmlFor="other">Kelengkapan lain</label><textarea id="other" rows={3} maxLength={1000} value={form.other} onChange={(e) => setForm({ ...form, other: e.target.value })} /></div>
            <div className="field"><label htmlFor="budget">Perkiraan anggaran (Rp)</label><input id="budget" type="number" min={0} value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} /></div>
            <div className="field wide"><label className="small"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Bisa dipilih Admin</label></div>
            <div className="modal-actions wide"><button type="button" className="btn ghost" onClick={close}>Batal</button><button className="btn">Simpan</button></div>
          </form>
        </Modal>
      )}
    </div>
  )
}
