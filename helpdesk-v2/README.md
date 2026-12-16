# IT Helpdesk UPITRA v2 (React + Rust + PostgreSQL)

## Menjalankan Secara Lokal (Development)
1. Pastikan PostgreSQL 16+ berjalan dan buat database `helpdesk_upitra`.
2. Salin `backend/.env.example` ke `backend/.env` dan sesuaikan `DATABASE_URL`.
3. Jalankan backend Rust (migrasi & seeder admin awal berjalan otomatis):
   ```bash
   cd backend
   cargo run
   ```
4. Jalankan frontend React:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

## Deployment Produksi (Docker Compose)
1. Buat `.env` di folder `helpdesk-v2` (tidak ikut git):
   ```bash
   POSTGRES_PASSWORD=ganti_dengan_password_kuat   # wajib; hindari karakter @ : / # ?
   FRONTEND_URL=https://helpdesk.upitra.ac.id
   SMTP_HOST=smtp.kampus.example
   SMTP_USER=helpdesk@upitra.ac.id
   SMTP_PASS=
   M365_TENANT_ID=
   M365_CLIENT_ID=
   M365_CLIENT_SECRET=
   M365_REDIRECT_URI=https://helpdesk.upitra.ac.id/api/auth/sso/office365/callback
   ```
2. Build frontend lalu jalankan stack:
   ```bash
   cd frontend && npm ci && npm run build && cd ..   # butuh Node 22+
   docker compose up -d --build
   ```
3. **Wajib pasang HTTPS** di depan port 80 (reverse proxy NAS, Caddy, atau nginx + sertifikat). Cookie sesi otomatis `Secure` bila `FRONTEND_URL` diawali `https://`.

Catatan keamanan:
- SSO hanya aktif bila `M365_TENANT_ID` berisi ID tenant kampus. `common` ditolak.
- SSO hanya untuk akun yang sudah dibuat Admin; tidak membuat akun baru. Penerusan permintaan laptop lewat email butuh SMTP.
- Backend mempercaya `X-Real-IP` hanya dari proxy di jaringan lokal. Jangan buka port 8080 ke publik.

## Backup & pemulihan

Service `backup` di Docker Compose membuat backup database dan lampiran saat dijalankan lalu tiap 24 jam ke `backups/`, disimpan 14 hari (`BACKUP_KEEP_DAYS`). Cek `docker compose logs backup`; baris `BACKUP GAGAL` berarti perlu diperiksa. Folder ini berisi data pribadi dan berada di server yang sama: salin rutin ke penyimpanan lain yang aksesnya dibatasi.

```bash
docker compose run --rm backup once     # backup sekarang

# Pulihkan (ganti TANGGAL sesuai nama berkas)
docker compose stop backend
docker compose exec -T postgres pg_restore -U helpdesk_user -d helpdesk_upitra --clean --if-exists < backups/db-TANGGAL.dump
docker compose run --rm --no-deps -T --entrypoint tar backend -C /app/uploads -xzf - < backups/uploads-TANGGAL.tar.gz
docker compose start backend
```

## MFA (verifikasi dua langkah)

- Opsional per akun, diaktifkan di menu **Akun** (aplikasi autentikator TOTP).
- Ponsel hilang: Admin/Superadmin memakai **Reset password** di menu Pengguna; MFA akun itu ikut mati.
- Superadmin tunggal yang kehilangan ponsel: `docker compose exec postgres psql -U helpdesk_user -d helpdesk_upitra -c "UPDATE users SET totp_enabled=FALSE, totp_secret=NULL WHERE email='...'"`.
- Login lewat Office 365 tidak meminta kode TOTP; aktifkan MFA di Microsoft 365 untuk jalur itu.

## Change management

Menu **Change Management**: setiap perubahan punya jenis, risiko, rencana, dan rencana rollback. *Standard* (risiko rendah) disetujui otomatis; *normal* dan *emergency* diputuskan Admin yang bukan pengajunya (Superadmin boleh). Hasil dicatat sebagai berhasil atau gagal/rollback, dan semua aksi masuk log audit.

## Retensi data

Data pribadi pada tiket selesai dan permintaan laptop yang sudah diputuskan/dibatalkan dianonimkan otomatis setelah 2 tahun. Backup lama masih memuat data tersebut sampai terhapus sesuai masa simpan.

## Blog & gambar

Admin menulis artikel di menu **Kelola Blog** dengan editor rich text. Gambar (JPG/PNG/WebP, maks. 5 MB) di-encode ulang tanpa EXIF lalu disimpan di MinIO, datanya di folder `media/` (ikut di-backup, tidak masuk git). MinIO tidak dibuka ke internet; gambar disajikan backend di `/api/media/`. Password MinIO: `MINIO_ROOT_PASSWORD`, atau `POSTGRES_PASSWORD` bila kosong (minimal 8 karakter).

## Tes
```bash
cd backend && cargo test
# Tes aturan akses: HANYA pada database kosong sekali pakai, server berjalan dengan ADMIN_PASSWORD yang sama
BASE_URL=http://127.0.0.1:8080 ADMIN_PASSWORD=... python3 tests/smoke.py
```

## Peran (RBAC)
Pelapor tiket tidak perlu akun (nomor + kode lacak). Pemohon laptop wajib punya akun **Dosen** atau **Tendik**, dibuat Admin di menu Pengguna.

| Peran (`users.role`) | Akses |
|---|---|
| Teknisi (`technician`) | Dashboard, tiket, Problem (RCA), laporan |
| Admin (`admin`) | Teknisi + persetujuan perbaikan, permintaan laptop, master spesifikasi, katalog, aset, artikel, pengguna (kecuali akun Admin/Superadmin), audit |
| Dosen (`dosen`), Tendik (`tendik`) | Bukan pengelola. Mengajukan permintaan laptop, memantau permintaannya sendiri, mengunduh surat rekomendasinya |
| Superadmin (`superadmin`) | Semua hak Admin + mengelola akun Admin/Superadmin + **Penandatangan Surat** |

Migrasi `0006` menonaktifkan akun Dosen/Mahasiswa lama (tidak dihapus). Minimal satu Superadmin aktif selalu dijaga.

## Persetujuan perbaikan
Kategori bertanda **Perlu persetujuan Admin** (menu Kategori & SLA; bawaan: kategori internet, Wi-Fi, website): saat Teknisi menandai "Sudah diperbaiki", tiket menjadi **Menunggu persetujuan Admin** dan jam SLA berhenti. Admin menyetujui atau mengembalikan dengan catatan.

## Permintaan laptop & surat rekomendasi
1. Dosen/Tendik masuk dengan akunnya lalu mengisi form di `/laptop`.
2. Admin membuka **Permintaan Laptop** (`/admin/laptop`), memilih spesifikasi dari **master data** (`/admin/laptop-specs`, semua kolom bisa diubah), lalu **Simpan**, **Setujui**, atau **Tolak** (wajib alasan). Pemohon mendapat email.
3. Admin bisa **meneruskan** ringkasan permintaan (beserta surat bila disetujui) ke alamat email mana pun.
4. Pemohon memantau di `/laptop` (permintaan lama tanpa akun: `/laptop/lacak`) dan mengunduh **surat rekomendasi PDF** berisi spesifikasi, tanda tangan Kepala Biro IT, dan **QR** untuk verifikasi di `/verifikasi/{kode}`.

Sebelum persetujuan pertama, Superadmin wajib mengisi **Penandatangan Surat** (`/admin/letter-settings`): nama & NIP Kepala Biro IT, jabatan, unggah gambar tanda tangan (PNG transparan disarankan), kop, kota, kode nomor surat, dan tujuan surat. Identitas penandatangan disalin ke setiap surat saat disetujui, jadi pergantian Kepala Biro tidak mengubah surat lama. Gambar tanda tangan disimpan di `UPLOAD_DIR/signatures/`.

`FRONTEND_URL` harus berisi alamat publik helpdesk, karena dipakai untuk tautan QR dan email. PDF dibuat langsung di backend Rust (`printpdf` + `qrcode`, font DejaVu Sans di `backend/assets/fonts`), tanpa layanan eksternal.
