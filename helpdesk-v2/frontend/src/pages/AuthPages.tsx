import { FormEvent, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { apiFetch } from '../api/client'
import { useAuth } from '../context/AuthContext'

export function LoginPage({ title = 'Masuk Pengelola' }: { title?: string }) {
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
    </div>
  )
}

