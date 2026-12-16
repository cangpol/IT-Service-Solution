import { FormEvent, useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, CheckCircle2, Eye, EyeOff, LifeBuoy, Lock, LogIn, Mail, ShieldCheck } from 'lucide-react'
import { apiFetch, User } from '../api/client'
import { useAuth } from '../context/AuthContext'

const POINTS = ['Penanganan tiket terpantau', 'Tim teknisi kampus', 'Panduan IT terpusat', 'Verifikasi dua langkah']

/** Halaman masuk layar penuh (di luar Layout). */
export function LoginPage() {
  const { refresh } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [code, setCode] = useState('')
  const [needCode, setNeedCode] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    document.title = 'Masuk — IT Helpdesk UPITRA'
  }, [])

  const { data: sso } = useQuery<{ office365_enabled: boolean }>({
    queryKey: ['sso-status'],
    queryFn: () => apiFetch('/api/auth/sso/status'),
  })

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const res = await apiFetch<{ mfa_required?: boolean; user?: User }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, code }),
      })
      if (res.mfa_required) {
        setNeedCode(true)
        return
      }
      await refresh()
      navigate(res.user?.role === 'dosen' || res.user?.role === 'tendik' ? '/laptop' : '/dashboard')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login gagal')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <aside className="login-side">
        <Link to="/" className="brand">
          <img src="/logo.png" alt="" width="46" height="46" />
          <div>IT Helpdesk<span>Universitas Pignatelli Triputra</span></div>
        </Link>
        <div>
          <span className="pill"><LifeBuoy size={14} aria-hidden />Layanan IT kampus</span>
          <h2>Teknologi lancar, kegiatan kampus terus berjalan.</h2>
          <p>Portal Biro Teknologi Informasi untuk menangani laporan gangguan, permintaan layanan, dan kebutuhan perangkat di UPITRA.</p>
          <ul>
            {POINTS.map((t) => <li key={t}><CheckCircle2 size={18} aria-hidden />{t}</li>)}
          </ul>
        </div>
        <small>© {new Date().getFullYear()} Universitas Pignatelli Triputra</small>
      </aside>
      <main className="login-main">
        <div className="login-form">
          <Link to="/" className="login-back"><ArrowLeft size={18} aria-hidden />Kembali ke Beranda</Link>
          <h1>Masuk ke IT Helpdesk</h1>
          <p>Masukkan email dan kata sandi akun Anda. Untuk Dosen, Tendik, dan tim IT.</p>
          {error && <div className="alert error" role="alert">{error}</div>}
          <form onSubmit={handleSubmit}>
            <div className="field">
              <label htmlFor="login-email">Alamat email</label>
              <div className="login-input">
                <Mail size={18} aria-hidden />
                <input id="login-email" type="email" required autoComplete="username" placeholder="nama@upitra.ac.id" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>
            <div className="field">
              <label htmlFor="login-password">Kata sandi</label>
              <div className="login-input">
                <Lock size={18} aria-hidden />
                <input id="login-password" type={show ? 'text' : 'password'} required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
                <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
                  {show ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                </button>
              </div>
            </div>
            {needCode && (
              <div className="field">
                <label htmlFor="login-code">Kode dari aplikasi autentikator</label>
                <div className="login-input">
                  <ShieldCheck size={18} aria-hidden />
                  <input id="login-code" type="text" required autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} />
                </div>
              </div>
            )}
            <button className="btn lg block" disabled={busy}><LogIn size={18} aria-hidden />{busy ? 'Memeriksa...' : 'Masuk ke Akun'}</button>
          </form>
          {sso?.office365_enabled && (
            <a href="/api/auth/sso/office365" className="btn lg ghost block login-ms">
              <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden><path fill="#f25022" d="M0 0h7.5v7.5H0z" /><path fill="#7fba00" d="M8.5 0H16v7.5H8.5z" /><path fill="#00a4ef" d="M0 8.5h7.5V16H0z" /><path fill="#ffb900" d="M8.5 8.5H16V16H8.5z" /></svg>
              Masuk dengan Microsoft
            </a>
          )}
          <p className="login-note">Belum punya akun atau lupa kata sandi? Hubungi Biro Teknologi Informasi.</p>
        </div>
      </main>
    </div>
  )
}
