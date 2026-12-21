import { confirmDelete, confirmDialog } from '../dialog'
import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, fmtDate, Role, ROLE_LABELS, User } from '../api/client'
import MfaSettings from '../components/MfaSettings'
import Modal from '../components/Modal'
import { Plus } from 'lucide-react'
import { useAuth } from '../context/AuthContext'

export function AdminUsersPage() {
  const qc = useQueryClient()
  const { user: me, isSuperadmin } = useAuth()
  const { data: users } = useQuery<User[]>({
    queryKey: ['admin-users'],
    queryFn: () => apiFetch('/api/admin/users'),
  })

  const [creating, setCreating] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [profile, setProfile] = useState({ identifier: '', department: '', phone: '' })
  const [editing, setEditing] = useState<{ id: number; full_name: string; identifier: string; department: string; phone: string } | null>(null)
  const [role, setRole] = useState<Role>('technician')
  const [tempPw, setTempPw] = useState<{ email: string; password: string } | null>(null)
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')

  // Admin biasa tidak dapat memberi/mengelola peran Admin dan Superadmin.
  const elevated: Role[] = ['admin', 'superadmin']
  const assignable = (Object.keys(ROLE_LABELS) as Role[]).filter((r) => isSuperadmin || !elevated.includes(r))

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      const res = await apiFetch<{ temp_password: string }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ full_name: fullName, email, role, ...profile }),
      })
      setTempPw({ email, password: res.temp_password })
      setCreating(false)
      setFullName('')
      setEmail('')
      setProfile({ identifier: '', department: '', phone: '' })
      await qc.invalidateQueries({ queryKey: ['admin-users'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const updateUser = async (u: User, nextRole: Role, isActive: boolean) => {
    setError('')
    try {
      await apiFetch(`/api/admin/users/${u.id}`, { method: 'PATCH', body: JSON.stringify({ role: nextRole, is_active: isActive }) })
    } catch (err) {
      setError((err as Error).message)
    }
    await qc.invalidateQueries({ queryKey: ['admin-users'] })
  }

  const saveProfile = async (e: FormEvent) => {
    e.preventDefault()
    if (!editing) return
    setError('')
    try {
      await apiFetch(`/api/admin/users/${editing.id}/profile`, { method: 'POST', body: JSON.stringify(editing) })
      setEditing(null)
      await qc.invalidateQueries({ queryKey: ['admin-users'] })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const PROFILE_FIELDS = [['identifier', 'NIM / NIP', 40], ['department', 'Unit / Prodi', 120], ['phone', 'No. telepon', 30]] as const

  const resetPassword = async (u: User) => {
    if (!(await confirmDialog('Reset password?', `Password ${u.email} diganti dan semua sesinya diakhiri.`, 'Ya, reset', true))) return
    setError('')
    try {
      const res = await apiFetch<{ temp_password: string }>(`/api/admin/users/${u.id}/reset`, { method: 'POST' })
      setTempPw({ email: u.email, password: res.temp_password })
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const deleteUser = async (u: User) => {
    if (!(await confirmDelete(`Akun ${u.email} akan dihapus permanen`, 'Tiketnya tetap tersimpan. Tindakan ini tidak dapat dibatalkan.'))) return
    setError('')
    try {
      await apiFetch(`/api/admin/users/${u.id}`, { method: 'DELETE' })
    } catch (err) {
      setError((err as Error).message)
    }
    await qc.invalidateQueries({ queryKey: ['admin-users'] })
  }

  const closeCreate = () => { setCreating(false); setError('') }
  const closeEdit = () => { setEditing(null); setError('') }

  return (
    <div>
      <div className="page-head">
        <h1>Manajemen Pengguna</h1>
        <button className="btn" onClick={() => { setError(''); setCreating(true) }}><Plus size={18} aria-hidden />Tambah Akun</button>
      </div>
      {error && !creating && !editing && <div className="alert error" role="alert">{error}</div>}
      <div className="card table-wrap">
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
                    <div className="actions">
                      {(u.id === me?.id || !locked) && (
                        <button className="btn sm ghost" onClick={() => { setError(''); setEditing({ id: u.id, full_name: u.full_name, identifier: u.identifier ?? '', department: u.department ?? '', phone: u.phone ?? '' }) }}>Ubah data</button>
                      )}
                      {!locked && (
                        <>
                          <button className="btn sm ghost" onClick={() => resetPassword(u)}>Reset password</button>
                          <button className="btn sm ghost" onClick={() => deleteUser(u)}>Hapus</button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
        {!isSuperadmin && <p className="small muted">Akun Admin dan Superadmin hanya dapat diubah oleh Superadmin.</p>}
      </div>

      {creating && (
        <Modal title="Tambah Akun" onClose={closeCreate}>
          {error && <div className="alert error" role="alert">{error}</div>}
          <form onSubmit={handleCreate}>
            <div className="field"><label htmlFor="adminpages-3">Nama lengkap *</label><input id="adminpages-3" type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
            <div className="field"><label htmlFor="adminpages-4">Email *</label><input id="adminpages-4" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <div className="field"><label htmlFor="adminpages-5">Peran</label>
              <select id="adminpages-5" value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {assignable.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
              </select></div>
            {PROFILE_FIELDS.map(([key, label, max]) => (
              <div key={key} className="field"><label htmlFor={`adminpages-6-${key}`}>{label}</label><input id={`adminpages-6-${key}`} type="text" maxLength={max} value={profile[key]} onChange={(e) => setProfile({ ...profile, [key]: e.target.value })} /></div>
            ))}
            <div className="modal-actions"><button type="button" className="btn ghost" onClick={closeCreate}>Batal</button><button className="btn">Buat Akun</button></div>
          </form>
        </Modal>
      )}

      {editing && (
        <Modal title="Ubah Data Diri" onClose={closeEdit}>
          {error && <div className="alert error" role="alert">{error}</div>}
          <form onSubmit={saveProfile}>
            <div className="field"><label htmlFor="adminpages-1">Nama lengkap *</label><input id="adminpages-1" type="text" required minLength={3} maxLength={120} value={editing.full_name} onChange={(e) => setEditing({ ...editing, full_name: e.target.value })} /></div>
            {PROFILE_FIELDS.map(([key, label, max]) => (
              <div key={key} className="field"><label htmlFor={`adminpages-2-${key}`}>{label}</label><input id={`adminpages-2-${key}`} type="text" maxLength={max} value={editing[key]} onChange={(e) => setEditing({ ...editing, [key]: e.target.value })} /></div>
            ))}
            <div className="modal-actions"><button type="button" className="btn ghost" onClick={closeEdit}>Batal</button><button className="btn">Simpan</button></div>
          </form>
        </Modal>
      )}

      {tempPw && (
        <Modal title="Password sementara" onClose={() => { setTempPw(null); setCopied(false) }}>
          <p>Untuk <b>{tempPw.email}</b>. Password hanya tampil sekali; sampaikan ke pemilik akun.</p>
          <p className="mono" style={{ fontSize: 20, textAlign: 'center', padding: 14, background: '#f3f9fe', borderRadius: 14 }}>{tempPw.password}</p>
          <div className="modal-actions">
            <button className="btn ghost" onClick={async () => { await navigator.clipboard?.writeText(tempPw.password); setCopied(true) }}>{copied ? 'Tersalin' : 'Salin'}</button>
            <button className="btn" onClick={() => { setTempPw(null); setCopied(false) }}>Selesai</button>
          </div>
        </Modal>
      )}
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
              <button className="btn sm ghost" onClick={async () => { if (!(await confirmDelete(`Blokir ${b.value} akan dihapus`))) return; await apiFetch(`/api/admin/blocklist/${b.id}`, { method: 'DELETE' }); await qc.invalidateQueries({ queryKey: ['admin-blocklist'] }) }}>Hapus</button>
            </div>
          ))}
          <form onSubmit={addBlock} className="row" style={{ marginTop: 12 }}>
            <select value={rtype} onChange={(e) => setRtype(e.target.value)} style={{ width: 'auto' }}><option value="email">Email</option><option value="ip">IP</option><option value="device">ID perangkat</option></select>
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
    <>
    <div className="narrow card">
      <h1>Pengaturan Akun</h1>
      {msg && <div className="alert success" role="status">{msg}</div>}
      {err && <div className="alert error" role="alert">{err}</div>}
      {user?.force_password_reset && <div className="alert">Ganti password sementara Anda untuk melanjutkan.</div>}
      <form onSubmit={handleSubmit}>
        <div className="field"><label htmlFor="adminpages-7">Password saat ini</label><input id="adminpages-7" type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></div>
        <div className="field"><label htmlFor="adminpages-8">Password baru (minimal 10 karakter)</label><input id="adminpages-8" type="password" required minLength={10} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
        <button className="btn">Simpan Password</button>
      </form>
    </div>
    {user && !user.force_password_reset && <MfaSettings />}
    </>
  )
}
