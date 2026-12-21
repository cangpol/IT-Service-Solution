import { confirmDelete } from '../dialog'
import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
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
        <h1>Master Data Spesifikasi Laptop</h1>
        <button className="btn" onClick={() => { setForm(EMPTY); setError(''); setOpen(true) }}><Plus size={18} aria-hidden />Tambah Spesifikasi</button>
      </div>
      {error && !open && <div className="alert error" role="alert">{error}</div>}
      {specs?.length === 0 && <p className="muted">Belum ada spesifikasi.</p>}
      {specs?.map((s) => (
        <div key={s.id} className="card">
          <div className="row between">
            <h3 style={{ margin: 0 }}>{s.name} {!s.is_active && <span className="badge">Nonaktif</span>}</h3>
            <span className="actions">
              <button className="btn sm ghost" onClick={() => edit(s)}>Ubah</button>
              <button className="btn sm ghost" onClick={() => remove(s)}>Hapus</button>
            </span>
          </div>
          <p className="small" style={{ margin: '8px 0 0' }}>{[s.cpu, s.ram, s.storage, s.display, s.gpu, s.os].filter(Boolean).join(' · ')}</p>
          {s.budget != null && <p className="small muted" style={{ margin: 0 }}>Anggaran Rp {s.budget.toLocaleString('id-ID')}</p>}
        </div>
      ))}
      {open && (
        <Modal title={form.id ? 'Ubah Spesifikasi' : 'Tambah Spesifikasi'} onClose={close}>
          {error && <div className="alert error" role="alert">{error}</div>}
          <form onSubmit={save}>
            {FIELDS.map(([key, label, max]) => (
              <div key={key} className="field">
                <label htmlFor={key}>{label}{key !== 'gpu' && ' *'}</label>
                <input id={key} type="text" required={key !== 'gpu'} maxLength={max} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
              </div>
            ))}
            <div className="field"><label htmlFor="other">Kelengkapan lain</label><textarea id="other" rows={3} maxLength={1000} value={form.other} onChange={(e) => setForm({ ...form, other: e.target.value })} /></div>
            <div className="field"><label htmlFor="budget">Perkiraan anggaran (Rp)</label><input id="budget" type="number" min={0} value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} /></div>
            <div className="field"><label className="small"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Bisa dipilih Admin</label></div>
            <div className="modal-actions"><button type="button" className="btn ghost" onClick={close}>Batal</button><button className="btn">Simpan</button></div>
          </form>
        </Modal>
      )}
    </div>
  )
}
