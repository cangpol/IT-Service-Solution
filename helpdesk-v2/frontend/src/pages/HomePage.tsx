import { FormEvent, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from 'react-router-dom'
import {
  AppWindow, ArrowRight, BookOpen, CheckCircle2, KeyRound, Laptop, LifeBuoy, LucideIcon, Mail, MonitorCog, Printer,
  Search, Send, ShieldCheck, Ticket, Wifi, Wrench,
} from 'lucide-react'
import { apiFetch, HomeData } from '../api/client'
import Announcements from '../components/Announcements'

// Kategori diatur Admin, jadi ikon dipilih dari kata kunci pada namanya.
const CATEGORY_ICONS: Array<[RegExp, LucideIcon]> = [
  [/jaringan|internet|wi-?fi/i, Wifi],
  [/akun|password|akses/i, KeyRound],
  [/printer|cetak/i, Printer],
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
  const [q, setQ] = useState('')
  const { data } = useQuery<HomeData>({
    queryKey: ['home'],
    queryFn: () => apiFetch<HomeData>('/api/home'),
  })

  const search = (e: FormEvent) => {
    e.preventDefault()
    navigate(`/blog${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''}`)
  }

  return (
    <div className="home">
      <Announcements items={data?.announcements} />

      <section className="hd-hero">
        <div className="hd-hero-text">
          <span className="eyebrow">Service Desk · Biro Teknologi Informasi</span>
          <h1>Ada kendala IT? <em>Kami bantu sampai beres.</em></h1>
          <p>Satu tempat untuk melaporkan gangguan, memantau perbaikan, dan mencari panduan layanan IT kampus.</p>
          <form className="hd-search" role="search" onSubmit={search}>
            <Search size={20} aria-hidden />
            <input type="search" aria-label="Cari panduan" placeholder="Cari solusi: Wi-Fi, password, printer..." value={q} onChange={(e) => setQ(e.target.value)} />
            <button className="btn">Cari</button>
          </form>
          <div className="row">
            <Link to="/submit" className="btn hd-cta"><Send size={18} aria-hidden />Buat Tiket</Link>
            <Link to="/track" className="btn hd-outline"><Ticket size={18} aria-hidden />Lacak Tiket</Link>
          </div>
        </div>
        <div className="hd-art" aria-hidden>
          <div className="hd-orb"><LifeBuoy size={44} /></div>
          <div className="hd-mock">
            <div className="hd-mock-head"><span>Alur tiket</span><i>contoh</i></div>
            <b>Wi-Fi ruang dosen putus</b>
            <ul>
              <li className="done"><CheckCircle2 size={18} />Laporan diterima</li>
              <li className="done"><CheckCircle2 size={18} />Teknisi ditugaskan</li>
              <li className="now"><Wrench size={18} />Sedang diperbaiki</li>
              <li><CheckCircle2 size={18} />Selesai</li>
            </ul>
          </div>
        </div>
      </section>

      {data?.categories && data.categories.length > 0 && (
        <section>
          <div className="hd-head">
            <h2>Apa kendala Anda?</h2>
            <p>Pilih kategori, form tiket langsung terisi.</p>
          </div>
          <div className="hd-cats">
            {data.categories.map((c) => {
              const Icon = categoryIcon(c.name)
              return (
                <Link key={c.id} to={`/submit?kategori=${c.id}`} className="hd-cat">
                  <span><Icon size={24} aria-hidden /></span>
                  <b>{c.name}</b>
                  <ArrowRight size={18} aria-hidden />
                </Link>
              )
            })}
          </div>
        </section>
      )}

      <section>
        <div className="hd-head">
          <h2>Cara kerjanya</h2>
          <p>Empat langkah dari laporan sampai selesai.</p>
        </div>
        <ol className="hd-steps">
          {STEPS.map(([Icon, title, text], i) => (
            <li key={title}>
              <span className="hd-step-icon"><Icon size={22} aria-hidden /><i>{i + 1}</i></span>
              <h3>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="hd-laptop">
        <span className="hd-laptop-icon"><Laptop size={34} aria-hidden /></span>
        <div>
          <span className="hd-pill">Khusus Dosen &amp; Tendik</span>
          <h2>Permintaan laptop kerja</h2>
          <p>Ajukan dengan akun kampus Anda, pantau keputusan Biro TI, lalu unduh surat rekomendasi setelah disetujui.</p>
        </div>
        <Link to="/laptop" className="btn">Ajukan permintaan<ArrowRight size={18} aria-hidden /></Link>
      </section>

      {data?.articles && data.articles.length > 0 && (
        <section>
          <div className="hd-head row between">
            <div>
              <h2>Panduan populer</h2>
              <p>Coba dulu, mungkin bisa selesai tanpa menunggu.</p>
            </div>
            <Link to="/blog" className="btn sm ghost">Semua panduan</Link>
          </div>
          <div className="grid g3">
            {data.articles.map((a) => (
              <Link key={a.id} to={`/blog?id=${a.id}`} className="card hd-article">
                <span><BookOpen size={20} aria-hidden /></span>
                <h3>{a.title}</h3>
                <p>{a.excerpt}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
