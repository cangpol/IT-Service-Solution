import { FormEvent, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { apiFetch } from '../api/client'
import { useAuth } from '../context/AuthContext'

export function LoginPage({ title = 'Masuk Sistem' }: { title?: string }) {
  const { refresh } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const { data: sso } = useQuery<{ office365_enabled: boolean }>({
    queryKey: ['sso-status'],
    queryFn: () => apiFetch('/api/auth/sso/status'),
  })

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      })
      await refresh()
      navigate('/dashboard')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal')
    }
  }

  return (
    <div className="narrow card">
      <h1>{title}</h1>
      {error && <div className="alert error">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field">
          <label>Email</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label>Password</label>
          <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button className="btn block">Masuk</button>
      </form>
      <div style={{ marginTop: 12 }}>
        <a
          href="/api/auth/sso/office365"
          className="btn ghost block"
          title={sso?.office365_enabled ? 'Masuk dengan akun Microsoft 365 kampus' : 'Perlu konfigurasi M365_CLIENT_ID di server'}
        >
          Masuk dengan Microsoft Office 365
        </a>
      </div>
      <p className="small muted" style={{ marginTop: 14 }}>
        Mahasiswa belum punya akun? <Link to="/mahasiswa/register">Daftar dengan email kampus</Link>.
      </p>
    </div>
  )
}

export function RegisterMahasiswaPage() {
  const [fullName, setFullName] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [department, setDepartment] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    try {
      const res = await apiFetch<{ message: string }>('/api/mahasiswa/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: fullName,
          identifier,
          department,
          email,
          phone: phone || null,
          password,
        }),
      })
      setSent(res.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registrasi gagal')
    }
  }

  if (sent) {
    return (
      <div className="narrow card">
        <h1>Periksa email Anda</h1>
        <div className="alert success">{sent}</div>
      </div>
    )
  }

  return (
    <div className="narrow card">
      <span className="badge">Portal Mahasiswa</span>
      <h1 style={{ marginTop: 8 }}>Registrasi Akun Mahasiswa</h1>
      {error && <div className="alert error">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field"><label>Nama lengkap *</label><input type="text" required minLength={3} value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
        <div className="grid g2">
          <div className="field"><label>NIM *</label><input type="text" required minLength={4} value={identifier} onChange={(e) => setIdentifier(e.target.value)} /></div>
          <div className="field"><label>Program Studi *</label><input type="text" required value={department} onChange={(e) => setDepartment(e.target.value)} /></div>
        </div>
        <div className="grid g2">
          <div className="field"><label>Email kampus *</label><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
          <div className="field"><label>No. WhatsApp</label><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
        </div>
        <div className="field"><label>Password (minimal 10 karakter) *</label><input type="password" required minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <button className="btn block">Daftar</button>
      </form>
    </div>
  )
}

export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  // Verifikasi lewat tombol, bukan otomatis: pemindai tautan email tidak boleh mengaktifkan akun.
  const verify = async () => {
    setError('')
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/verify-email', {
        method: 'POST',
        body: JSON.stringify({ token: params.get('token') ?? '' }),
      })
      setMsg(res.message)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verifikasi gagal')
    }
  }

  return (
    <div className="narrow card">
      <h1>Verifikasi Email</h1>
      {error && <div className="alert error">{error}</div>}
      {msg ? (
        <>
          <div className="alert success">{msg}</div>
          <Link to="/mahasiswa/login" className="btn block">Masuk</Link>
        </>
      ) : (
        <button className="btn block" onClick={verify}>Verifikasi email saya</button>
      )}
    </div>
  )
}
