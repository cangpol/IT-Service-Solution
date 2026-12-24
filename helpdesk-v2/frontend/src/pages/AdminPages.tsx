import { confirmDelete, confirmDialog } from '../dialog'
import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { apiFetch, fmtDate, Role, ROLE_LABELS, User } from '../api/client'
import MfaSettings from '../components/MfaSettings'
import Modal from '../components/Modal'
import { Activity, KeyRound, Pencil, Plus, Search, ShieldBan, Trash2, Unlock } from 'lucide-react'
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
  const [q, setQ] = useState('')
  const [roleFilter, setRoleFilter] = useState('')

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

  const shown = users?.filter((u) => (!roleFilter || u.role === roleFilter) && `${u.full_name} ${u.email}`.toLowerCase().includes(q.trim().toLowerCase())) ?? []
  const roleCount = (r: string) => users?.filter((u) => u.role === r).length ?? 0
  const initials = (n: string) => n.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

  const closeCreate = () => { setCreating(false); setError('') }
  const closeEdit = () => { setEditing(null); setError('') }

  return (
    <div>
      <div className="page-head">
        <div><h1>Pengguna</h1><p className="muted small">Kelola akun, peran, dan status akses.</p></div>
        <button className="btn" onClick={() => { setError(''); setCreating(true) }}><Plus size={18} aria-hidden />Tambah Akun</button>
      </div>
      {error && !creating && !editing && <div className="alert error" role="alert">{error}</div>}
      <div className="chips" role="group" aria-label="Filter peran">
        <button type="button" className={`chip-btn${roleFilter === '' ? ' on' : ''}`} onClick={() => setRoleFilter('')}>Semua<b>{users?.length ?? 0}</b></button>
        {(Object.keys(ROLE_LABELS) as Role[]).filter((r) => roleCount(r) > 0).map((r) => (
          <button key={r} type="button" className={`chip-btn${roleFilter === r ? ' on' : ''}`} onClick={() => setRoleFilter(r)}>{ROLE_LABELS[r]}<b>{roleCount(r)}</b></button>
        ))}
        <label className="search chips-search"><Search size={16} aria-hidden /><input type="search" aria-label="Cari pengguna" placeholder="Cari nama atau email" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      </div>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Pengguna</th><th>Peran</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            {users && shown.length === 0 && <tr><td colSpan={4} className="muted">Tidak ada pengguna yang cocok.</td></tr>}
            {shown.map((u) => {
              const locked = u.id === me?.id || (!isSuperadmin && elevated.includes(u.role))
              return (
                <tr key={u.id}>
                  <td>
                    <div className="uwho"><span className="avatar-sm" aria-hidden>{initials(u.full_name)}</span><span><b>{u.full_name}{u.id === me?.id && <small className="muted"> (Anda)</small>}</b><div className="small muted">{u.email}</div></span></div>
                  </td>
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
                    {locked ? <span className={`badge ${u.is_active ? 'a-active' : 'a-retired'}`}>{u.is_active ? 'Aktif' : 'Nonaktif'}</span> : (
                      <label className="small"><input type="checkbox" checked={u.is_active} onChange={(e) => updateUser(u, u.role, e.target.checked)} /> Aktif</label>
                    )}
                  </td>
                  <td>
                    <div className="actions">
                      {(u.id === me?.id || !locked) && (
                        <button className="btn sm ghost" onClick={() => { setError(''); setEditing({ id: u.id, full_name: u.full_name, identifier: u.identifier ?? '', department: u.department ?? '', phone: u.phone ?? '' }) }}><Pencil size={14} aria-hidden />Ubah</button>
                      )}
                      {!locked && (
                        <>
                          <button className="btn sm ghost" aria-label={`Reset password ${u.full_name}`} title="Reset password" onClick={() => resetPassword(u)}><KeyRound size={14} aria-hidden /></button>
                          <button className="btn sm ghost" aria-label={`Hapus ${u.full_name}`} title="Hapus akun" onClick={() => deleteUser(u)}><Trash2 size={14} aria-hidden /></button>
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

const BLOCK_TYPES: Record<string, string> = { email: 'Email', ip: 'IP', device: 'ID perangkat' }
const AUDIT_LABELS: Record<string, string> = {
  'user.create': 'Akun dibuat', 'user.update': 'Akun diubah', 'user.profile': 'Profil akun diubah', 'user.delete': 'Akun dihapus',
  'user.reset_password': 'Password direset', 'user.mfa_enable': 'MFA diaktifkan', 'user.mfa_disable': 'MFA dinonaktifkan',
  'asset.create': 'Aset ditambah', 'asset.update': 'Aset diubah', 'category.delete': 'Kategori dihapus',
  'kb.create': 'Artikel dibuat', 'kb.update': 'Artikel diubah', 'kb.delete': 'Artikel dihapus',
  'spec.create': 'Spesifikasi ditambah', 'spec.update': 'Spesifikasi diubah', 'spec.delete': 'Spesifikasi dihapus',
  'laptop.forward': 'Permintaan laptop diteruskan', 'change.create': 'Perubahan diajukan',
  'letter.settings': 'Pengaturan surat diubah', 'letter.signature': 'Tanda tangan surat diubah', 'letter.signer_signature': 'Tanda tangan penandatangan diubah',
  'reports.export': 'Laporan diekspor', 'license.approve': 'Lisensi disetujui', 'license.reject': 'Lisensi ditolak',
  'laptop.save': 'Spesifikasi laptop disimpan', 'laptop.approve': 'Permintaan laptop disetujui', 'laptop.reject': 'Permintaan laptop ditolak',
}

export function AdminSecurityPage() {
  const qc = useQueryClient()
  const { data: blocklist } = useQuery<Array<{ id: number; type: string; value: string; reason?: string; created_at?: string }>>({
    queryKey: ['admin-blocklist'],
    queryFn: () => apiFetch('/api/admin/blocklist'),
  })
  const { data: audit } = useQuery<Array<{ id: number; actor_name: string; action: string; target?: string; created_at: string }>>({
    queryKey: ['admin-audit'],
    queryFn: () => apiFetch('/api/admin/audit'),
  })

  const [adding, setAdding] = useState(false)
  const [rtype, setRtype] = useState('email')
  const [value, setValue] = useState('')
  const [reason, setReason] = useState('')
  const [q, setQ] = useState('')
  const [limit, setLimit] = useState(25)

  const close = () => { setAdding(false); setValue(''); setReason('') }
  const addBlock = async (e: FormEvent) => {
    e.preventDefault()
    await apiFetch('/api/admin/blocklist', { method: 'POST', body: JSON.stringify({ rtype, value, reason: reason || undefined }) })
    close()
    await qc.invalidateQueries({ queryKey: ['admin-blocklist'] })
  }

  const needle = q.trim().toLowerCase()
  const rows = (audit ?? []).filter((a) => !needle || `${AUDIT_LABELS[a.action] ?? ''} ${a.action} ${a.target ?? ''} ${a.actor_name}`.toLowerCase().includes(needle))

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Audit &amp; Blokir</h1>
          <p className="muted">Kelola pelapor yang diblokir dan pantau aktivitas pengelola.</p>
        </div>
        <button className="btn" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />Tambah Blokir</button>
      </div>

      <div className="card">
        <div className="card-head"><h2><ShieldBan size={18} aria-hidden />Daftar Blokir <span className="badge">{blocklist?.length ?? 0}</span></h2></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Jenis</th><th>Nilai</th><th>Alasan</th><th>Sejak</th><th>Aksi</th></tr></thead>
            <tbody>
              {blocklist?.length === 0 && <tr><td colSpan={5}><div className="empty"><i><ShieldBan size={24} aria-hidden /></i><p>Belum ada yang diblokir.</p></div></td></tr>}
              {blocklist?.map((b) => (
                <tr key={b.id}>
                  <td><span className={`badge blk-${b.type}`}>{BLOCK_TYPES[b.type] ?? b.type}</span></td>
                  <td className="mono" style={{ wordBreak: 'break-all' }}>{b.value}</td>
                  <td className="small">{b.reason || '-'}</td>
                  <td className="small">{b.created_at ? fmtDate(b.created_at) : '-'}</td>
                  <td><div className="actions"><button className="btn sm ghost" onClick={async () => { if (!(await confirmDelete(`Blokir ${b.value} akan dihapus`))) return; await apiFetch(`/api/admin/blocklist/${b.id}`, { method: 'DELETE' }); await qc.invalidateQueries({ queryKey: ['admin-blocklist'] }) }}><Unlock size={14} aria-hidden />Buka blokir</button></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-head">
          <h2><Activity size={18} aria-hidden />Log Aktivitas Terbaru</h2>
          <label className="search chips-search"><Search size={16} aria-hidden /><input type="search" aria-label="Cari log" placeholder="Cari aksi, pelaku, atau target" value={q} onChange={(e) => { setQ(e.target.value); setLimit(25) }} /></label>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Waktu</th><th>Pelaku</th><th>Aktivitas</th><th>Target</th></tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={4}><div className="empty"><i><Activity size={24} aria-hidden /></i><p>Tidak ada aktivitas yang cocok.</p></div></td></tr>}
              {rows.slice(0, limit).map((a) => (
                <tr key={a.id}>
                  <td className="small" style={{ whiteSpace: 'nowrap' }}>{fmtDate(a.created_at)}</td>
                  <td>{a.actor_name}</td>
                  <td><span className="badge" title={a.action}>{AUDIT_LABELS[a.action] ?? a.action}</span></td>
                  <td className="small" style={{ wordBreak: 'break-word' }}>{a.target || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {rows.length > limit && <button className="btn sm ghost" style={{ marginTop: 12 }} onClick={() => setLimit((n) => n + 25)}>Tampilkan lebih banyak ({rows.length - limit})</button>}
      </div>

      {adding && (
        <Modal title="Tambah Blokir" onClose={close}>
          <form onSubmit={addBlock}>
            <div className="field"><label htmlFor="sec-type">Jenis</label>
              <select id="sec-type" value={rtype} onChange={(e) => setRtype(e.target.value)}>{Object.entries(BLOCK_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="field"><label htmlFor="sec-value">Nilai *</label><input id="sec-value" type="text" required value={value} onChange={(e) => setValue(e.target.value)} /></div>
            <div className="field"><label htmlFor="sec-reason">Alasan</label><input id="sec-reason" type="text" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></div>
            <div className="modal-actions"><button type="button" className="btn ghost" onClick={close}>Batal</button><button className="btn">Blokir</button></div>
          </form>
        </Modal>
      )}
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

  const initials = (user?.full_name ?? '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
  return (
    <div className="narrow">
      <div className="card acct">
        <span className="avatar-lg" aria-hidden>{initials}</span>
        <div>
          <h1>{user?.full_name}</h1>
          <div className="muted small">{user?.email}</div>
          {user && <span className="badge">{ROLE_LABELS[user.role] ?? user.role}</span>}
        </div>
      </div>
      <div className="card">
        <h2><KeyRound size={18} aria-hidden />Ganti Password</h2>
        {msg && <div className="alert success" role="status">{msg}</div>}
        {err && <div className="alert error" role="alert">{err}</div>}
        {user?.force_password_reset && <div className="alert">Ganti password sementara Anda untuk melanjutkan.</div>}
        <form onSubmit={handleSubmit}>
          <div className="field"><label htmlFor="adminpages-7">Password saat ini</label><input id="adminpages-7" type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></div>
          <div className="field"><label htmlFor="adminpages-8">Password baru (minimal 10 karakter)</label><input id="adminpages-8" type="password" required minLength={10} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div>
          <button className="btn">Simpan Password</button>
        </form>
      </div>
      {user && !user.force_password_reset && <MfaSettings />}
    </div>
  )
}
