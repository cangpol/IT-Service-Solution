# IT Helpdesk UPITRA (CodeIgniter 4)

Sistem tiket pengaduan IT berbasis **CodeIgniter 4.7** + **Shield** (autentikasi/otorisasi). Kode Next.js lama sudah diarsipkan di luar repositori ini (folder `legacy`) dan tidak dipakai lagi.

Tampilan memakai palet **biru dan putih saja** (`public/assets/app.css`, variabel `--b*`).

## Menjalankan (lokal)
```bash
composer install
cp env .env              # atur CI_ENVIRONMENT=development dan database
php spark migrate --all
php spark db:seed InitialSeeder   # cetak password admin sementara (sekali)
php spark serve                    # http://localhost:8080
```
Lokal boleh memakai SQLite (`database.default.DBDriver = SQLite3`, `database.default.database = helpdesk.db`); produksi memakai MySQL — lihat `env.production.example`.

## Peran (RBAC)
| Peran (grup Shield) | Akses |
|---|---|
| Pelapor anonim | Buat tiket, lacak & balas dengan **nomor tiket + kode lacak**, beri penilaian |
| **Mahasiswa** (`user`) | Dashboard tiket miliknya saja |
| **Dosen/Tendik** (`lecturer`) | Portal `/dosen` (login `/dosen/login`), lapor kendala berlabel **Dosen**, dan **permintaan laptop** (`/laptop`) |
| **Teknisi** (`technician`) | Semua tiket, status/prioritas/penugasan, catatan internal, laporan |
| **Admin** (`admin`) | Teknisi + pengguna (kecuali akun Admin/Superadmin), kategori, SLA, KB, audit log, **verifikasi & persetujuan permintaan laptop** |
| **Superadmin** (`superadmin`) | Semua hak Admin + mengelola akun Admin/Superadmin + **identitas & tanda tangan Kepala Biro IT** |

Saat migrasi, admin pertama (id terkecil) otomatis menjadi Superadmin. Minimal satu Superadmin aktif harus selalu tersisa.

## Permintaan laptop & surat rekomendasi
1. **Dosen/Tendik** mengisi form di `/laptop/new`: status kepegawaian, unit, kebutuhan, **alasan** (min. 30 karakter), perangkat saat ini, tanggal dibutuhkan.
2. **Admin** membuka *Administrasi → Permintaan Laptop*, memilih paket spesifikasi acuan (Standar/Menengah/Tinggi/Kustom, semua kolom bisa diubah), lalu **Simpan spesifikasi**, **Setujui**, atau **Tolak** (wajib alasan). Pemohon mendapat email.
3. Setelah disetujui, Dosen/Tendik mengunduh **surat rekomendasi PDF** (nomor `001/REK-LPT/BTI/XII/2026`) berisi data pemohon, alasan, spesifikasi minimum, **watermark "DISETUJUI"**, **gambar tanda tangan Kepala Biro IT**, dan **QR verifikasi** untuk diserahkan ke procurement.
4. Procurement memindai QR → halaman publik `/verifikasi/{kode}` menampilkan data minimal surat untuk memastikan keasliannya.

**Sebelum persetujuan pertama**, Superadmin wajib mengisi *Administrasi → Penandatangan Surat*: nama & NIP Kepala Biro IT, jabatan, unggah gambar tanda tangan (PNG transparan disarankan), kop, kota, kode nomor surat, dan tujuan surat. Identitas penandatangan disalin ke setiap surat saat disetujui, jadi pergantian Kepala Biro tidak mengubah surat lama. Gambar tanda tangan disimpan di `writable/uploads/signatures/` (di luar webroot).

PDF dibuat dengan `dompdf/dompdf` dan QR dengan `chillerlan/php-qrcode` (butuh ekstensi PHP `gd`). Jalankan `composer install` ulang setelah menarik perubahan ini.

## Fitur
Nomor tiket berurutan (`UPITRA-2026-00001`) · kode lacak acak (hash di DB) · workflow status tervalidasi · SLA respons & penyelesaian per prioritas (jeda saat *Menunggu*) · lampiran aman · catatan internal · CSAT · KB · laporan + ekspor CSV · audit log · email notifikasi.

## Keamanan (ringkas)
CSRF global, header keamanan + CSP, throttle (login/submit/track), honeypot server-side, validasi input di server, akses tiket dijaga di query (404 untuk tiket orang lain), data internal tidak pernah dikirim ke pelapor, upload whitelist + nama acak di `writable/`, password hash (Shield) + kebijakan password, tanpa akun bawaan, wajib ganti password sementara, audit log aksi admin.

## Pengujian
`vendor/bin/phpunit` menjalankan tes unit (SLA, token, spam, alur & RBAC permintaan laptop). Alur utama (submit, lacak, RBAC, IDOR, upload berbahaya, workflow status) sudah diuji manual dengan curl.

## Upload foto kendala
- Form laporan punya tombol **Pilih / ambil foto** (banyak foto sekaligus, pratinjau, bisa dihapus sebelum kirim). Maks. 10 file/kiriman, 5 MB/file, JPG/PNG/WEBP (+ dokumen PDF/TXT/LOG).
- File disimpan di folder aplikasi `writable/uploads/` (di luar webroot) dengan nama acak. **Database hanya menyimpan nama file** (`attachments.stored_name`, `original_name`, `mime`, `size`), bukan isi file.
- Foto tampil sebagai galeri di detail tiket untuk teknisi dan pelapor yang berhak; file internal tidak pernah terlihat pelapor.
- Server PHP harus mengizinkan upload besar: `upload_max_filesize=6M`, `post_max_size=64M` (atur di PHP Synology, lihat bagian Synology di bawah). Lokal: `php -d upload_max_filesize=6M -d post_max_size=64M -S localhost:8080 -t public vendor/codeigniter4/framework/system/rewrite.php`.

## Catatan produksi
- Di belakang reverse proxy/Synology, atur `Config\App::$proxyIPs` agar IP pelapor (dipakai anti-spam & lockout) terbaca benar.
- `THROTTLE_DISABLED=1` hanya berlaku bila `CI_ENVIRONMENT` bukan `production`.

## Pop-up (SweetAlert2)
Semua notifikasi dan konfirmasi CRUD memakai SweetAlert2 (tidak ada `alert()`/`confirm()` bawaan browser). Library disimpan lokal di `public/assets/vendor/` (v11.26.25, MIT) agar sesuai CSP; logika di `public/assets/app.js`, tema biru-putih di `app.css`.
- Pesan flash server (sukses/error/validasi) otomatis tampil sebagai pop-up. Password sementara tampil tanpa menutup otomatis, dengan tombol **Salin**.
- Konfirmasi: tambahkan `data-confirm="..."` (opsional `data-confirm-title`, `data-confirm-ok`) pada `<form>`, atau pada tombol submit tertentu.

## Pasang di Synology NAS (tanpa Docker)
Kebutuhan: **MariaDB 10** (paket Synology), **Web Station** dengan **PHP 8.2+** (ekstensi `intl`, `mysqli`, `mbstring`, `curl`, `gd`), dan **phpMyAdmin**.

1. **Database** — buka phpMyAdmin → tab **Import** → pilih `helpdeks_db.sql` → **Go**. Berkas ini membuat database `helpdeks_db` (utf8mb4), 20 tabel, kategori, kebijakan SLA, 3 artikel bantuan, dan satu akun admin. Aman diimpor ulang (tidak menimpa data).
   - Jika akun phpMyAdmin Anda tidak boleh membuat database: buat database `helpdeks_db` (collation `utf8mb4_unicode_ci`) lebih dulu, hapus dua baris `CREATE DATABASE` dan `USE` di awal berkas, lalu impor ke database itu.
   - Disarankan membuat pengguna MySQL khusus (bukan root): phpMyAdmin → **User accounts** → tambah `helpdeks_user`, hak akses hanya pada `helpdeks_db`.
2. **Berkas aplikasi** — unggah seluruh folder proyek (termasuk `vendor/`; jalankan `composer install --no-dev` di PC dulu) ke folder web NAS. **Document root harus menunjuk ke folder `public/`**, bukan folder induknya.
3. **Konfigurasi** — salin `env.production.example` menjadi `.env`, isi `app.baseURL`, `database.default.username/password`, dan SMTP. `.env` tidak boleh dapat diakses dari web.
4. **Izin tulis** — folder `writable/` (dan isinya: `uploads`, `session`, `cache`, `logs`) harus bisa ditulis oleh user web server (`http`/`nobody`).
5. **PHP** — di Web Station → Pengaturan PHP, set `upload_max_filesize = 6M`, `post_max_size = 64M`, `max_file_uploads = 20`, `expose_php = Off`.
6. **Login pertama** — masuk dengan `admin@upitra.ac.id` dan password sementara dari pembuat berkas SQL. Sistem langsung meminta ganti password. Segera ubah email admin lewat pembuatan admin baru bila perlu.
7. **HTTPS** — aktifkan sertifikat (Let's Encrypt di DSM) dan `app.forceGlobalSecureRequests = true`.