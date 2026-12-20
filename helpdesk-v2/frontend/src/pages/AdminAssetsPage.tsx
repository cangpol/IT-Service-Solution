import { confirmDelete } from '../dialog'
import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch } from '../api/client'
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
      await qc.invalidateQueries({ queryKey: ['admin-assets'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const save = (e: FormEvent) => {
    e.preventDefault()
    run(() => apiFetch('/api/admin/assets', { method: 'POST', body: JSON.stringify(form) }), 'Aset disimpan.')
  }

  const remove = async (a: Asset) => {
    if (await confirmDelete(`Aset ${a.asset_tag} akan dihapus`)) run(() => apiFetch(`/api/admin/assets/${a.id}`, { method: 'DELETE' }), 'Aset dihapus.')
  }

  return (
    <div>
      <Suggestions />
      <h1>Inventaris Aset IT (CMDB)</h1>
      {notice && <div className="alert success" role="status">{notice}</div>}
      {error && <div className="alert error" role="alert">{error}</div>}
      <div className="split">
        <div className="card">
          <table>
            <thead><tr><th>Kode</th><th>Nama</th><th>Tipe</th><th>Lokasi</th><th>Status</th><th>Tiket</th><th>Aksi</th></tr></thead>
            <tbody>
              {assets?.map((a) => (
                <tr key={a.id}>
                  <td className="mono">{a.asset_tag}</td>
                  <td>{a.name}{a.notes && <div className="small muted">{a.notes}</div>}</td>
                  <td>{a.type}</td>
                  <td>{a.location}</td>
                  <td><span className="badge">{STATUS[a.status] ?? a.status}</span></td>
                  <td>{a.ticket_count}</td>
                  <td>
                    <div className="row">
                      <button className="btn sm ghost" onClick={() => setForm({ id: a.id, asset_tag: a.asset_tag, name: a.name, rtype: a.type, location: a.location, status: a.status, notes: a.notes ?? '' })}>Ubah</button>
                      <button className="btn sm ghost" onClick={() => remove(a)}>Hapus</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>{form.id ? 'Ubah Aset IT' : 'Tambah Aset IT'}</h2>
          <form onSubmit={save}>
            <div className="field"><label htmlFor="adminassetspage-1">Kode Aset *</label><input id="adminassetspage-1" type="text" required maxLength={50} value={form.asset_tag} onChange={(e) => set({ asset_tag: e.target.value })} placeholder="AP-GDA-01" /></div>
            <div className="field"><label htmlFor="adminassetspage-2">Nama Perangkat *</label><input id="adminassetspage-2" type="text" required maxLength={150} value={form.name} onChange={(e) => set({ name: e.target.value })} /></div>
            <div className="field"><label htmlFor="adminassetspage-3">Tipe *</label><input id="adminassetspage-3" type="text" required maxLength={50} value={form.rtype} onChange={(e) => set({ rtype: e.target.value })} /></div>
            <div className="field"><label htmlFor="adminassetspage-4">Lokasi *</label><input id="adminassetspage-4" type="text" required maxLength={150} list="lokasi-kampus" value={form.location} onChange={(e) => set({ location: e.target.value })} /></div>
            <div className="field"><label htmlFor="adminassetspage-5">Status</label>
              <select id="adminassetspage-5" value={form.status} onChange={(e) => set({ status: e.target.value })}>
                {Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select></div>
            <div className="field"><label htmlFor="adminassetspage-6">Catatan</label><input id="adminassetspage-6" type="text" maxLength={255} value={form.notes} onChange={(e) => set({ notes: e.target.value })} /></div>
            <div className="row">
              <button className="btn">Simpan Aset</button>
              {form.id && <button type="button" className="btn ghost" onClick={() => setForm(EMPTY)}>Batal</button>}
            </div>
          </form>
        </div>
      </div>
    </div>
  )
}
