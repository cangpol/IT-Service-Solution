const LOCATIONS = ['Gedung A - Lantai 1', 'Gedung A - Lantai 2', 'Gedung B - Ruang Kelas', 'Laboratorium Komputer', 'Perpustakaan', 'Ruang Dosen', 'Area Parkir / Taman Kampus']

const EXAMPLES = [
  'Wifi lemot di ruang dosen',
  'Wifi sering putus-putus',
  'Tidak bisa terhubung ke Wifi kampus',
  'Website tidak bisa diakses',
  'Website jurnal/e-library terblokir',
  'Akses SIAKAD / e-learning bermasalah',
  'Proyektor tidak menyala di ruang kelas',
  'Lupa password email kampus',
  'Printer tidak bisa mencetak',
  'Komputer ruang dosen sangat lambat',
]

/** Daftar saran untuk atribut `list` pada input lokasi dan judul. */
export default function Suggestions() {
  return (
    <>
      <datalist id="lokasi-kampus">{LOCATIONS.map((v) => <option key={v} value={v} />)}</datalist>
      <datalist id="contoh-kendala">{EXAMPLES.map((v) => <option key={v} value={v} />)}</datalist>
    </>
  )
}
