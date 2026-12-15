import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, fmtDate, Problem } from '../api/client'

export default function ProblemsPage() {
  const qc = useQueryClient()
  const { data: problems } = useQuery<Problem[]>({
    queryKey: ['problems'],
    queryFn: () => apiFetch<Problem[]>('/api/problems'),
  })

  const [title, setTitle] = useState('')
  const [rootCause, setRootCause] = useState('')
  const [workaround, setWorkaround] = useState('')

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/problems', {
      method: 'POST',
      body: JSON.stringify({ title, root_cause: rootCause || null, workaround: workaround || null }),
    })
    setTitle('')
    setRootCause('')
    setWorkaround('')
    await qc.invalidateQueries({ queryKey: ['problems'] })
  }

  return (
    <div>
      <h1>Problem Management &amp; Known Error (RCA)</h1>
      <div className="split">
        <div className="card">
          <h2>Daftar Problem</h2>
          <table>
            <thead><tr><th>Nomor</th><th>Judul</th><th>Status</th><th>Dibuat</th></tr></thead>
            <tbody>
              {(!problems || problems.length === 0) && <tr><td colSpan={4} className="muted">Belum ada catatan Problem.</td></tr>}
              {problems?.map((p) => (
                <tr key={p.id}>
                  <td className="mono">{p.problem_number}</td>
                  <td>
                    <b>{p.title}</b>
                    {p.workaround && <div className="small muted">Workaround: {p.workaround}</div>}
                  </td>
                  <td><span className="badge">{p.status}</span></td>
                  <td className="small">{fmtDate(p.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>Buat Catatan Problem</h2>
          <form onSubmit={handleCreate}>
            <div className="field"><label>Judul Problem *</label><input type="text" required minLength={5} value={title} onChange={(e) => setTitle(e.target.value)} /></div>
            <div className="field"><label>Root Cause (RCA)</label><textarea value={rootCause} onChange={(e) => setRootCause(e.target.value)} /></div>
            <div className="field"><label>Workaround (KEDB)</label><textarea value={workaround} onChange={(e) => setWorkaround(e.target.value)} /></div>
            <button className="btn block">Simpan Problem</button>
          </form>
        </div>
      </div>
    </div>
  )
}
