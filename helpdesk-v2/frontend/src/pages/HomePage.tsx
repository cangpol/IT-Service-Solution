import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { BookOpen, Laptop, Search, Send } from 'lucide-react'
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

      <div className="hero home">
        <div>
          <span className="eyebrow">Layanan IT Kampus UPITRA</span>
          <h1>Ada kendala IT? Laporkan, kami tindak lanjuti.</h1>
          <p>Jaringan, perangkat, akun, atau aplikasi kampus. Pantau progresnya kapan saja dengan nomor tiket dan kode lacak, tanpa perlu akun.</p>
          <div className="row">
            <Link to="/submit" className="btn">Lapor Kendala</Link>
            <Link to="/track" className="btn ghost">Lacak Tiket</Link>
          </div>
        </div>
      </div>

      <div className="grid g4">
        {([
          ['/submit', Send, 'Buat Tiket', 'Laporkan kendala sebagai mahasiswa, dosen, tamu, atau tenaga kependidikan.'],
          ['/track', Search, 'Lacak Tiket', 'Cek status, lihat respons tim IT, atau kirim ulang kode lacak.'],
          ['/laptop', Laptop, 'Permintaan Laptop', 'Ajukan kebutuhan laptop dan unduh surat rekomendasi setelah disetujui.'],
          ['/blog', BookOpen, 'Blog Teknis', 'Panduan dan informasi teknis dari Biro Teknologi Informasi.'],
        ] as const).map(([to, Icon, title, text]) => (
          <Link key={to} to={to} className="card feature">
            <span><Icon size={22} aria-hidden /></span>
            <h3>{title}</h3>
            <p>{text}</p>
          </Link>
        ))}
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
