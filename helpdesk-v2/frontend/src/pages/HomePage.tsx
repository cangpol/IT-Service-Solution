import { FormEvent, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import {
  AppWindow, ArrowRight, BookOpen, CheckCircle2, KeyRound, Laptop, LifeBuoy, LucideIcon, Mail, MonitorCog, Printer,
  Search, Send, ShieldCheck, Sparkles, Ticket, Wifi, Wrench,
} from 'lucide-react'
import { apiFetch, HomeData } from '../api/client'
import Announcements from '../components/Announcements'
import { useAuth } from '../context/AuthContext'

// Kategori diatur Admin, jadi ikon dipilih dari kata kunci pada namanya.
const CATEGORY_ICONS: Array<[RegExp, LucideIcon]> = [
  [/jaringan|internet|wi-?fi/i, Wifi],
  [/akun|password|akses/i, KeyRound],
  [/printer|cetak|proyektor/i, Printer],
  [/lunak|aplikasi|software|sistem/i, AppWindow],
  [/keras|perangkat|komputer|laptop/i, MonitorCog],
  [/email|surel/i, Mail],
  [/keamanan/i, ShieldCheck],
]
const categoryIcon = (name: string) => CATEGORY_ICONS.find(([re]) => re.test(name))?.[1] ?? LifeBuoy

const STEPS: Array<[LucideIcon, string, string]> = [
  [Send, 'Laporkan', 'Isi form singkat. Tidak perlu akun.'],
  [Ticket, 'Terima nomor tiket', 'Simpan nomor dan kode lacak untuk memantau.'],
  [Wrench, 'Ditangani teknisi', 'Balasan dan progres tampil di halaman lacak.'],
  [CheckCircle2, 'Selesai', 'Konfirmasi hasilnya dan beri penilaian.'],
]

export default function HomePage() {
  const navigate = useNavigate()
  const { user, isStaff } = useAuth()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  const { data } = useQuery<HomeData>({
    queryKey: ['home'],
    queryFn: () => apiFetch<HomeData>('/api/home'),
  })

  const report = (e: FormEvent) => {
    e.preventDefault()
    navigate(`/submit${category ? `?kategori=${category}` : ''}`)
  }
  const search = (e: FormEvent) => {
    e.preventDefault()
    navigate(`/blog${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
  }

  return (
    <div className="home">
      <Announcements items={data?.announcements} />

      <section className="hd-hero">
        <div className="hd-hero-text">
          <span className="pill"><Sparkles size={14} aria-hidden />Service Desk · Biro Teknologi Informasi</span>
          <h1>Ada kendala IT? Kami bantu <em>sampai beres</em></h1>
          <p>Satu tempat untuk melaporkan gangguan, memantau perbaikan, dan mencari panduan layanan IT <b>Universitas Pignatelli Triputra</b>.</p>
          <div className="row">
            <Link to="/submit" className="btn lg">Buat Tiket<ArrowRight size={18} aria-hidden /></Link>
            <Link to="/track" className="btn lg ghost"><Ticket size={18} aria-hidden />Lacak Tiket</Link>
          </div>
        </div>
        <div className="hd-quick">
          <h2>Bantuan cepat</h2>
          <p>Cari panduannya dulu, atau langsung laporkan.</p>
          <form role="search" onSubmit={search}>
            <label htmlFor="home-search">Cari panduan</label>
            <div className="hd-input">
              <Search size={18} aria-hidden />
              <input id="home-search" type="search" placeholder="Wi-Fi, password, printer..." value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <button className="btn ghost block">Cari panduan</button>
          </form>
          <div className="hd-or"><span>atau</span></div>
          <form onSubmit={report}>
            <label htmlFor="home-category">Kategori kendala</label>
            <select id="home-category" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">Pilih kategori...</option>
              {data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <button className="btn block">Laporkan kendala ini<ArrowRight size={18} aria-hidden /></button>
          </form>
        </div>
      </section>

      {data?.categories && data.categories.length > 0 && (
        <section>
          <div className="hd-head">
            <span className="pill">Kategori layanan</span>
            <h2>Apa kendala Anda?</h2>
            <p>Pilih kategori yang paling dekat, form tiket langsung terisi.</p>
          </div>
          <div className="hd-cats">
            {data.categories.map((c) => {
              const Icon = categoryIcon(c.name)
              return (
                <Link key={c.id} to={`/submit?kategori=${c.id}`} className="hd-cat">
                  <span className="icon-tile"><Icon size={22} aria-hidden /></span>
                  <b>{c.name}</b>
                  <i><ArrowRight size={16} aria-hidden /></i>
                </Link>
              )
            })}
          </div>
        </section>
      )}

      <section>
        <div className="hd-head">
          <span className="pill">Proses mudah &amp; transparan</span>
          <h2>Alur Penanganan Tiket</h2>
          <p>Empat langkah dari laporan sampai selesai. Setiap tahap bisa Anda pantau.</p>
        </div>
        <ol className="hd-steps">
          {STEPS.map(([Icon, title, text], i) => (
            <li key={title}>
              <span className="hd-step-icon"><Icon size={22} aria-hidden /></span>
              <h3>{i + 1}. {title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {user && !isStaff && (
        <section className="hd-laptop">
          <span className="icon-tile big"><Laptop size={32} aria-hidden /></span>
          <div>
            <h2>Permintaan laptop kerja</h2>
            <p>Ajukan kebutuhan laptop, pantau keputusan Biro TI, lalu unduh surat rekomendasi setelah disetujui.</p>
          </div>
          <Link to="/laptop" className="btn">Buka permintaan laptop<ArrowRight size={18} aria-hidden /></Link>
        </section>
      )}

      {data?.articles && data.articles.length > 0 && (
        <section>
          <div className="hd-head">
            <span className="pill">Blog teknis</span>
            <h2>Panduan Populer</h2>
            <p>Coba dulu, mungkin bisa selesai tanpa menunggu.</p>
          </div>
          <div className="grid g3">
            {data.articles.map((a) => (
              <Link key={a.id} to={`/blog?id=${a.id}`} className="hd-article">
                <span className="icon-tile"><BookOpen size={20} aria-hidden /></span>
                <h3>{a.title}</h3>
                <p>{a.excerpt}</p>
                <em>Baca panduan<ArrowRight size={16} aria-hidden /></em>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="hd-band">
        <span className="pill">Masih butuh bantuan?</span>
        <h2>Tim IT UPITRA siap membantu Anda</h2>
        <p>Laporkan kendalanya sekarang. Anda akan mendapat nomor tiket untuk memantau penanganannya.</p>
        <div className="row">
          <Link to="/submit" className="btn lg">Buat Tiket<ArrowRight size={18} aria-hidden /></Link>
          <Link to="/blog" className="btn lg ghost"><BookOpen size={18} aria-hidden />Lihat panduan</Link>
        </div>
      </section>
    </div>
  )
}
