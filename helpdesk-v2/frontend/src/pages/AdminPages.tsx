import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, fmtDate, Role, ROLE_LABELS, User } from '../api/client'
import { useAuth } from '../context/AuthContext'

export function AdminCatalogPage() {
  const qc = useQueryClient()
  const { data } = useQuery<{
    categories: Array<{ id: number; name: string; description?: string; is_active: boolean }>
    sla: Array<{ priority: string; response_minutes: number; resolution_minutes: number }>
    announcements: Array<{ id: number; title: string; message: string; severity: string }>
    holidays: Array<{ id: number; holiday_date: string; name: string }>
  }>({
    queryKey: ['admin-catalog'],
    queryFn: () => apiFetch('/api/admin/catalog'),
  })

  const [catName, setCatName] = useState('')
  const [catDesc, setCatDesc] = useState('')
  const [annTitle, setAnnTitle] = useState('')
  const [annMsg, setAnnMsg] = useState('')
  const [annSev, setAnnSev] = useState('warning')
  const [holDate, setHolDate] = useState('')
  const [holName, setHolName] = useState('')

  const addCategory = async (e: FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/admin/categories', { method: 'POST', body: JSON.stringify({ name: catName, description: catDesc || null }) })
    setCatName('')
    setCatDesc('')
    await qc.invalidateQueries({ queryKey: ['admin-catalog'] })
  }

  const addAnnouncement = async (e: FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/admin/announcements', { method: 'POST', body: JSON.stringify({ title: annTitle, message: annMsg, severity: annSev }) })
    setAnnTitle('')
    setAnnMsg('')
    await qc.invalidateQueries({ queryKey: ['admin-catalog'] })
  }

  const addHoliday = async (e: FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/admin/holidays', { method: 'POST', body: JSON.stringify({ holiday_date: holDate, name: holName }) })
    setHolDate('')
    setHolName('')
    await qc.invalidateQueries({ queryKey: ['admin-catalog'] })
  }

  return (
    <div>
      <h1>Katalog, SLA, Pengumuman &amp; Hari Libur</h1>
      <div className="grid g2">
        <div className="card">
          <h2>Kategori Layanan</h2>
          {data?.categories.map((c) => (
            <div key={c.id} className="small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <b>{c.name}</b> — <span className="muted">{c.description || '-'}</span>
            </div>
          ))}
          <form onSubmit={addCategory} className="row" style={{ marginTop: 12 }}>
            <input type="text" required placeholder="Nama kategori" value={catName} onChange={(e) => setCatName(e.target.value)} style={{ flex: 1 }} />
            <input type="text" placeholder="Deskripsi" value={catDesc} onChange={(e) => setCatDesc(e.target.value)} style={{ flex: 1 }} />
            <button className="btn sm">Tambah</button>
          </form>
        </div>

        <div className="card">
          <h2>Kebijakan SLA (Menit Jam Kerja)</h2>
          <table>
            <thead><tr><th>Prioritas</th><th>Respons</th><th>Penyelesaian</th></tr></thead>
            <tbody>
              {data?.sla.map((s) => (
                <tr key={s.priority}>
                  <td><b>{s.priority}</b></td>
                  <td>{s.response_minutes} mnt</td>
                  <td>{s.resolution_minutes} mnt</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid g2">
        <div className="card">
          <h2>Pengumuman Layanan / Gangguan Massal</h2>
          {data?.announcements.map((a) => (
            <div key={a.id} className="row between small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <div><b>{a.title}</b> ({a.severity})<div className="muted">{a.message}</div></div>
              <button className="btn sm ghost" onClick={async () => { await apiFetch(`/api/admin/announcements/${a.id}`, { method: 'DELETE' }); await qc.invalidateQueries({ queryKey: ['admin-catalog'] }) }}>Hapus</button>
            </div>
          ))}
          <form onSubmit={addAnnouncement} style={{ marginTop: 12 }}>
            <div className="field"><input type="text" required placeholder="Judul pengumuman" value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} /></div>
            <div className="field"><select value={annSev} onChange={(e) => setAnnSev(e.target.value)}><option value="info">Info</option><option value="warning">Peringatan</option><option value="critical">Kritis</option></select></div>
            <div className="field"><textarea required placeholder="Pesan..." value={annMsg} onChange={(e) => setAnnMsg(e.target.value)} /></div>
            <button className="btn sm">Terbitkan</button>
          </form>
        </div>

        <div className="card">
          <h2>Kalender Hari Libur Nasional</h2>
          {data?.holidays.map((h) => (
            <div key={h.id} className="row between small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span><b className="mono">{h.holiday_date}</b> — {h.name}</span>
              <button className="btn sm ghost" onClick={async () => { await apiFetch(`/api/admin/holidays/${h.id}`, { method: 'DELETE' }); await qc.invalidateQueries({ queryKey: ['admin-catalog'] }) }}>Hapus</button>
            </div>
          ))}
          <form onSubmit={addHoliday} className="row" style={{ marginTop: 12 }}>
            <input type="date" required value={holDate} onChange={(e) => setHolDate(e.target.value)} style={{ width: 'auto' }} />
            <input type="text" required placeholder="Nama hari libur" value={holName} onChange={(e) => setHolName(e.target.value)} style={{ flex: 1 }} />
            <button className="btn sm">Tambah</button>
          </form>
        </div>
      </div>
    </div>
  )
}

export function AdminAssetsPage() {
  const qc = useQueryClient()
  const { data: assets } = useQuery<Array<{ id: number; asset_tag: string; name: string; type: string; location: string; status: string }>>({
    queryKey: ['admin-assets'],
    queryFn: () => apiFetch('/api/admin/assets'),
  })

  const [tag, setTag] = useState('')
  const [name, setName] = useState('')
  const [rtype, setRtype] = useState('Access Point')
  const [location, setLocation] = useState('')

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/admin/assets', { method: 'POST', body: JSON.stringify({ asset_tag: tag, name, rtype, location, status: 'active' }) })
    setTag('')
    setName('')
    setLocation('')
    await qc.invalidateQueries({ queryKey: ['admin-assets'] })
  }

  return (
    <div>
      <h1>Inventaris Aset IT (CMDB)</h1>
      <div className="split">
        <div className="card">
          <table>
            <thead><tr><th>Kode</th><th>Nama</th><th>Tipe</th><th>Lokasi</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {assets?.map((a) => (
                <tr key={a.id}>
                  <td className="mono">{a.asset_tag}</td>
                  <td>{a.name}</td>
                  <td>{a.type}</td>
                  <td>{a.location}</td>
                  <td><span className="badge">{a.status}</span></td>
                  <td><button className="btn sm ghost" onClick={async () => { await apiFetch(`/api/admin/assets/${a.id}`, { method: 'DELETE' }); await qc.invalidateQueries({ queryKey: ['admin-assets'] }) }}>Hapus</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card">
          <h2>Tambah Aset IT</h2>
          <form onSubmit={handleSave}>
            <div className="field"><label>Kode Aset *</label><input type="text" required value={tag} onChange={(e) => setTag(e.target.value)} placeholder="AP-GDA-01" /></div>
            <div className="field"><label>Nama Perangkat *</label><input type="text" required value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className="field"><label>Tipe</label><input type="text" required value={rtype} onChange={(e) => setRtype(e.target.value)} /></div>
            <div className="field"><label>Lokasi *</label><input type="text" required value={location} onChange={(e) => setLocation(e.target.value)} /></div>
            <button className="btn block">Simpan Aset</button>
          </form>
        </div>
      </div>
    </div>
  )
}

export function AdminUsersPage() {
  const qc = useQueryClient()
  const { user: me, isSuperadmin } = useAuth()
  const { data: users } = useQuery<User[]>({
    queryKey: ['admin-users'],
    queryFn: () => apiFetch('/api/admin/users'),
  })

  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('technician')
  const [tempPw, setTempPw] = useState<{ email: string; password: string } | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  // Admin biasa tidak dapat memberi/mengelola peran Admin dan Superadmin.
  const elevated: Role[] = ['admin', 'superadmin']
  const assignable = (Object.keys(ROLE_LABELS) as Role[]).filter((r) => isSuperadmin || !elevated.includes(r))

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      const res = await apiFetch<{ temp_password: string }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ full_name: fullName, email, role }),
      })
      setTempPw({ email, password: res.temp_password })
      setFullName('')
      setEmail('')
      await qc.invalidateQueries({ queryKey: ['admin-users'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const updateUser = async (u: User, nextRole: Role, isActive: boolean) => {
    setError('')
    setNotice('')
    try {
      await apiFetch(`/api/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ role: nextRole, is_active: isActive }) })
      setNotice(`Akun ${u.email} diperbarui.`)
    } catch (err) {
      setError((err as Error).message)
    }
    await qc.invalidateQueries({ queryKey: ['admin-users'] })
  }

  const resetPassword = async (u: User) => {
    if (!window.confirm(`Reset password ${u.email}? Semua sesinya akan diakhiri.`)) return
    setError('')
    setNotice('')
    setTempPw(null)
    try {
      const res = await apiFetch<{ temp_password: string }>(`/api/admin/users/${u.id}/reset`, { method: 'POST' })
      setTempPw({ email: u.email, password: res.temp_password })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const deleteUser = async (u: User) => {
    if (!window.confirm(`Hapus permanen akun ${u.email}? Tiketnya tetap tersimpan. Tindakan ini tidak dapat dibatalkan.`)) return
    setError('')
    setNotice('')
    try {
      await apiFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' })
      setNotice(`Akun ${u.email} dihapus.`)
    } catch (err) {
      setError((err as Error).message)
    }
    await qc.invalidateQueries({ queryKey: ['admin-users'] })
  }

  return (
    <div>
      <h1>Manajemen Pengguna</h1>
      {tempPw && <div className="alert success">Password sementara untuk {tempPw.email} (tampil sekali): <b className="mono">{tempPw.password}</b></div>}
      {notice && <div className="alert success">{notice}</div>}
      {error && <div className="alert error">{error}</div>}
      <div className="split">
        <div className="card">
          <table>
            <thead><tr><th>Nama</th><th>Email</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              {users?.map((u) => {
                const locked = u.id === me?.id || (!isSuperadmin && elevated.includes(u.role))
                return (
                  <tr key={u.id}>
                    <td>{u.full_name}</td>
                    <td>{u.email}</td>
                    <td>
                      {locked ? (
                        <span className="badge">{ROLE_LABELS[u.role] ?? u.role}</span>
                      ) : (
                        <select value={u.role} aria-label={`Peran ${u.full_name}`} onChange={(e) => updateUser(u, e.target.value as Role, u.is_active)}>
                          {assignable.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                        </select>
                      )}
                    </td>
                    <td>
                      {locked ? (u.is_active ? 'Aktif' : 'Nonaktif') : (
                        <label className="small"><input type="checkbox" checked={u.is_active} onChange={(e) => updateUser(u, u.role, e.target.checked)} /> Aktif</label>
                      )}
                    </td>
                    <td>
                      {!locked && (
                        <div className="row">
                          <button className="btn sm ghost" onClick={() => resetPassword(u)}>Reset password</button>
                          <button className="btn sm ghost" onClick={() => deleteUser(u)}>Hapus</button>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!isSuperadmin && <p className="small muted">Akun Admin dan Superadmin hanya dapat diubah oleh Superadmin.</p>}
        </div>
        <div className="card">
          <h2>Tambah Akun</h2>
          <form onSubmit={handleCreate}>
            <div className="field"><label>Nama lengkap *</label><input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
            <div className="field"><label>Email *</label><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="field"><label>Peran</label>
              <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {assignable.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select></div>
            <button className="btn block">Buat Akun</button>
          </form>
        </div>
      </div>
    </div>
  )
}

export function AdminSecurityPage() {
  const qc = useQueryClient()
  const { data: blocklist } = useQuery<Array<{ id: number; type: string; value: string; reason?: string }>>({
    queryKey: ['admin-blocklist'],
    queryFn: () => apiFetch('/api/admin/blocklist'),
  })
  const { data: audit } = useQuery<Array<{ id: number; actor_name: string; action: string; target?: string; created_at: string }>>({
    queryKey: ['admin-audit'],
    queryFn: () => apiFetch('/api/admin/audit'),
  })

  const [rtype, setRtype] = useState('email')
  const [value, setValue] = useState('')

  const addBlock = async (e: FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/admin/blocklist', { method: 'POST', body: JSON.stringify({ rtype, value }) })
    setValue('')
    await qc.invalidateQueries({ queryKey: ['admin-blocklist'] })
  }

  return (
    <div>
      <h1>Keamanan: Blocklist &amp; Audit Log</h1>
      <div className="grid g2">
        <div className="card">
          <h2>Daftar Blokir (Spam)</h2>
          {blocklist?.map((b) => (
            <div key={b.id} className="row between small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <span><b>[{b.type}]</b> {b.value}</span>
              <button className="btn sm ghost" onClick={async () => { await apiFetch(`/api/admin/blocklist/${b.id}`, { method: 'DELETE' }); await qc.invalidateQueries({ queryKey: ['admin-blocklist'] }) }}>Hapus</button>
            </div>
          ))}
          <form onSubmit={addBlock} className="row" style={{ marginTop: 12 }}>
            <select value={rtype} onChange={(e) => setRtype(e.target.value)} style={{ width: 'auto' }}><option value="email">Email</option><option value="ip">IP</option></select>
            <input type="text" required placeholder="Nilai" value={value} onChange={(e) => setValue(e.target.value)} style={{ flex: 1 }} />
            <button className="btn sm">Blokir</button>
          </form>
        </div>

        <div className="card">
          <h2>Audit Log Terbaru</h2>
          {audit?.slice(0, 20).map((a) => (
            <div key={a.id} className="small" style={{ padding: '6px 0', borderBottom: '1px solid var(--border)' }}>
              <b>{a.action}</b> — {a.target || '-'}
              <div className="muted">{a.actor_name} · {fmtDate(a.created_at)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function AccountPage() {
  const { user, refresh } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setMsg('')
    setErr('')
    try {
      await apiFetch('/api/account/password', { method: 'POST', body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }) })
      setCurrentPassword('')
      setNewPassword('')
      await refresh()
      setMsg('Password berhasil diperbarui.')
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Gagal mengubah password')
    }
  }

  return (
    <div className="narrow card">
      <h1>Pengaturan Akun</h1>
      {msg && <div className="alert success">{msg}</div>}
      {err && <div className="alert error">{err}</div>}
      {user?.force_password_reset && <div className="alert">Ganti password sementara Anda untuk melanjutkan.</div>}
      <form onSubmit={handleSubmit}>
        <div className="field"><label>Password saat ini</label><input type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></div>
        <div className="field"><label>Password baru (minimal 10 karakter)</label><input type="password" required minLength={10} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
        <button className="btn">Simpan Password</button>
      </form>
    </div>
  )
}
