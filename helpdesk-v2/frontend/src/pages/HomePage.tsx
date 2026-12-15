import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { apiFetch, HomeData } from '../api/client'
import Announcements from '../components/Announcements'

export default function HomePage() {
  const { data } = useQuery<HomeData>({
    queryKey: ['home'],
    queryFn: () => apiFetch<HomeData>('/api/home'),
  })

  return (
    <div>
      <Announcements items={data?.announcements} />

      <div className="card" style={{ background: 'linear-gradient(135deg, #0a2a66, #1d4ed8)', color: '#fff' }}>
        <span className="small" style={{ opacity: 0.85 }}>Layanan IT Kampus UPITRA</span>
        <h1 style={{ margin: '6px 0 8px' }}>Ada kendala IT? Laporkan, kami tindak lanjuti.</h1>
        <p style={{ maxWidth: 620, opacity: 0.9 }}>
          Buat tiket pengaduan untuk jaringan, perangkat, akun, atau aplikasi kampus. Pantau progresnya kapan saja dengan nomor tiket dan kode lacak.
        </p>
        <div className="row" style={{ marginTop: 14 }}>
          <Link to="/submit" className="btn" style={{ background: '#fff', color: '#0a2a66', borderColor: '#fff' }}>Lapor Kendala</Link>
          <Link to="/track" className="btn ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,0.6)' }}>Lacak Tiket</Link>
        </div>
      </div>

      <div className="grid g3">
        <Link to="/submit" className="card">
          <h3>Buat Tiket</h3>
          <p className="small muted">Laporkan kendala sebagai mahasiswa, dosen, tamu, atau tenaga kependidikan.</p>
        </Link>
        <Link to="/track" className="card">
          <h3>Lacak Tiket</h3>
          <p className="small muted">Cek status, lihat respons tim IT, atau kirim ulang kode lacak.</p>
        </Link>
        <Link to="/laptop" className="card">
          <h3>Permintaan Laptop</h3>
          <p className="small muted">Ajukan kebutuhan laptop dan unduh surat rekomendasi setelah disetujui.</p>
        </Link>
        <Link to="/blog" className="card">
          <h3>Blog Teknis</h3>
          <p className="small muted">Panduan dan informasi teknis dari Biro Teknologi Informasi.</p>
        </Link>
      </div>

      {data?.articles && data.articles.length > 0 && (
        <>
          <h2>Artikel Populer</h2>
          <div className="grid g2">
            {data.articles.map((a) => (
              <Link key={a.id} to={`/blog?id=${a.id}`} className="card">
                <h3 style={{ margin: '0 0 6px' }}>{a.title}</h3>
                <p className="small muted" style={{ margin: 0 }}>{a.excerpt}</p>
              </Link>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
