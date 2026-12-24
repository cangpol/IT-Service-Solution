import { confirmDelete } from '../dialog'
import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../api/client'
import { Monitor, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import Modal from '../components/Modal'
import Suggestions from '../components/Suggestions'

interface Asset {
  id: number
  asset_tag: string
  name: string
  type: string
  location: string
  status: string
  notes?: string | null
  ticket_count: number
}

const STATUS: Record<string, string> = { active: 'Aktif', maintenance: 'Perbaikan', retired: 'Nonaktif' }
const EMPTY = { id: null as number | null, asset_tag: '', name: '', rtype: 'Access Point', location: '', status: 'active', notes: '' }

export default function AdminAssetsPage() {
  const qc = useQueryClient()
  const { data: assets } = useQuery<Asset[]>({ queryKey: ['admin-assets'], queryFn: () => apiFetch('/api/admin/assets') })
  const [form, setForm] = useState(EMPTY)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [st, setSt] = useState('')

  const set = (patch: Partial<typeof EMPTY>) => setForm((f) => ({ ...f, ...patch }))

  const run = async (request: () => Promise<unknown>) => {
    setError('')
    try {
      await request()
      setForm(EMPTY)
      setOpen(false)
      await qc.invalidateQueries({ queryKey: ['admin-assets'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const save = (e: FormEvent) => {
    e.preventDefault()
    run(() => apiFetch('/api/admin/assets', { method: 'POST', body: JSON.stringify(form) }))
  }

  const remove = async (a: Asset) => {
    if (await confirmDelete(`Aset ${a.asset_tag} akan dihapus`)) run(() => apiFetch(`/api/admin/assets/${a.id}`, { method: 'DELETE' }))
  }

  const close = () => { setOpen(false); setForm(EMPTY); setError('') }
  const edit = (a: Asset) => { setError(''); setOpen(true); setForm({ id: a.id, asset_tag: a.asset_tag, name: a.name, rtype: a.type, location: a.location, status: a.status, notes: a.notes ?? '' }) }

  const shown = assets?.filter((a) => (!st || a.status === st) && `${a.asset_tag} ${a.name} ${a.type} ${a.location}`.toLowerCase().includes(q.trim().toLowerCase())) ?? []
  const count = (k: string) => assets?.filter((a) => a.status === k).length ?? 0

  return (
    <div>
      <Suggestions />
      <div className="page-head">
        <div><h1>Aset IT</h1><p className="muted small">Inventaris perangkat (CMDB) yang bisa dikaitkan ke tiket.</p></div>
        <button className="btn" onClick={() => { setForm(EMPTY); setError(''); setOpen(true) }}><Plus size={18} aria-hidden />Tambah Aset</button>
      </div>
      {error && !open && <div className="alert error" role="alert">{error}</div>}
      <div className="chips" role="group" aria-label="Status aset">
        <button type="button" className={`chip-btn${st === '' ? ' on' : ''}`} onClick={() => setSt('')}>Semua<b>{assets?.length ?? 0}</b></button>
        {Object.entries(STATUS).map(([k, v]) => <button key={k} type="button" className={`chip-btn${st === k ? ' on' : ''}`} onClick={() => setSt(k)}>{v}<b>{count(k)}</b></button>)}
        <label className="search chips-search"><Search size={16} aria-hidden /><input type="search" aria-label="Cari aset" placeholder="Cari kode, nama, lokasi" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Kode</th><th>Perangkat</th><th>Lokasi</th><th>Status</th><th>Tiket</th><th>Aksi</th></tr></thead>
          <tbody>
            {assets && shown.length === 0 && <tr><td colSpan={6}><div className="empty"><i><Monitor size={24} aria-hidden /></i><p>{assets.length ? 'Tidak ada aset yang cocok.' : 'Belum ada aset.'}</p></div></td></tr>}
            {shown.map((a) => (
              <tr key={a.id}>
                <td className="mono"><b>{a.asset_tag}</b></td>
                <td>{a.name}<div className="small muted">{a.type}{a.notes ? ` · ${a.notes}` : ''}</div></td>
                <td>{a.location}</td>
                <td><span className={`badge a-${a.status}`}>{STATUS[a.status] ?? a.status}</span></td>
                <td>{a.ticket_count}</td>
                <td>
                  <div className="actions">
                    <button className="btn sm ghost" aria-label={`Ubah ${a.asset_tag}`} onClick={() => edit(a)}><Pencil size={14} aria-hidden />Ubah</button>
                    <button className="btn sm ghost" aria-label={`Hapus ${a.asset_tag}`} onClick={() => remove(a)}><Trash2 size={14} aria-hidden /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {open && (
        <Modal title={form.id ? 'Ubah Aset IT' : 'Tambah Aset IT'} onClose={close}>
          {error && <div className="alert error" role="alert">{error}</div>}
          <form onSubmit={save} className="spec-form">
            <div className="field"><label htmlFor="adminassetspage-1">Kode Aset *</label><input id="adminassetspage-1" type="text" required maxLength={50} value={form.asset_tag} onChange={(e) => set({ asset_tag: e.target.value })} placeholder="AP-GDA-01" /></div>
            <div className="field wide"><label htmlFor="adminassetspage-2">Nama Perangkat *</label><input id="adminassetspage-2" type="text" required maxLength={150} value={form.name} onChange={(e) => set({ name: e.target.value })} /></div>
            <div className="field"><label htmlFor="adminassetspage-3">Tipe *</label><input id="adminassetspage-3" type="text" required maxLength={50} value={form.rtype} onChange={(e) => set({ rtype: e.target.value })} /></div>
            <div className="field"><label htmlFor="adminassetspage-4">Lokasi *</label><input id="adminassetspage-4" type="text" required maxLength={150} list="lokasi-kampus" value={form.location} onChange={(e) => set({ location: e.target.value })} /></div>
            <div className="field"><label htmlFor="adminassetspage-5">Status</label>
              <select id="adminassetspage-5" value={form.status} onChange={(e) => set({ status: e.target.value })}>
                {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></div>
            <div className="field wide"><label htmlFor="adminassetspage-6">Catatan</label><input id="adminassetspage-6" type="text" maxLength={255} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></div>
            <div className="modal-actions wide"><button type="button" className="btn ghost" onClick={close}>Batal</button><button className="btn">Simpan Aset</button></div>
          </form>
        </Modal>
      )}
    </div>
  )
}
