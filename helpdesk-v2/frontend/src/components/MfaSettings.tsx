import { FormEvent, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ShieldCheck } from 'lucide-react'
import { apiFetch } from '../api/client'

export default function MfaSettings() {
  const qc = useQueryClient()
  const { data } = useQuery<{ enabled: boolean }>({ queryKey: ['mfa'], queryFn: () => apiFetch('/api/account/mfa') })
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const run = async (action: () => Promise<void>) => {
    setError('')
    try {
      await action()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const start = () => run(async () => setSetup(await apiFetch('/api/account/mfa/setup', { method: 'POST' })))

  const submit = (e: FormEvent) => {
    e.preventDefault()
    run(async () => {
      const path = data?.enabled ? '/api/account/mfa/disable' : '/api/account/mfa/enable'
      await apiFetch(path, { method: 'POST', body: JSON.stringify({ code, password }) })
      setSetup(null)
      setCode('')
      setPassword('')
      await qc.invalidateQueries({ queryKey: ['mfa'] })
    })
  }

  if (!data) return null

  return (
    <div className="card">
      <h2><ShieldCheck size={18} aria-hidden />Verifikasi Dua Langkah (MFA) <span className={`badge ${data.enabled ? 'a-active' : 'a-retired'}`}>{data.enabled ? 'Aktif' : 'Belum aktif'}</span></h2>
      <p className="muted">
        {data.enabled
          ? 'Aktif. Login meminta kode dari aplikasi autentikator.'
          : 'Belum aktif. Gunakan Google Authenticator, Microsoft Authenticator, atau sejenisnya.'}
      </p>
      {error && <div className="alert error" role="alert">{error}</div>}
      {!data.enabled && !setup && <button className="btn" onClick={start}>Aktifkan MFA</button>}
      {(data.enabled || setup) && (
        <form onSubmit={submit}>
          {setup && !data.enabled && (
            <>
              <img width={200} height={200} alt="QR code untuk aplikasi autentikator" src={`data:image/svg+xml;utf8,${encodeURIComponent(setup.qr)}`} />
              <p className="small">Tidak bisa memindai? Masukkan kunci ini: <span className="mono">{setup.secret}</span></p>
            </>
          )}
          {data.enabled && (
            <div className="field"><label htmlFor="mfa-password">Password</label><input id="mfa-password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
          )}
          <div className="field"><label htmlFor="mfa-code">Kode 6 digit</label><input id="mfa-code" type="text" required inputMode="numeric" autoComplete="one-time-code" maxLength={7} value={code} onChange={(e) => setCode(e.target.value)} /></div>
          <button className="btn">{data.enabled ? 'Matikan MFA' : 'Verifikasi & Aktifkan'}</button>
        </form>
      )}
    </div>
  )
}
