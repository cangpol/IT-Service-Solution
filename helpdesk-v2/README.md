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
- Pendaftaran mandiri mahasiswa butuh SMTP (verifikasi email). Tanpa SMTP, masuk lewat SSO atau akun buatan Admin.
- Backend mempercaya `X-Real-IP` hanya dari proxy di jaringan lokal. Jangan buka port 8080 ke publik.

## Tes
```bash
cd backend && cargo test
# Tes aturan akses: HANYA pada database kosong sekali pakai, server berjalan dengan ADMIN_PASSWORD yang sama
BASE_URL=http://127.0.0.1:8080 ADMIN_PASSWORD=... python3 tests/smoke.py
```

## Peran (RBAC)
| Peran (`users.role`) | Akses |
|---|---|
| Mahasiswa (`user`) | Tiket miliknya |
| Dosen/Tendik (`lecturer`) | Tiket miliknya + **Permintaan Laptop** (`/laptop`) |
| Teknisi (`technician`) | Semua tiket, Problem (RCA), laporan |
| Admin (`admin`) | Teknisi + katalog, aset, pengguna (kecuali akun Admin/Superadmin), audit, **verifikasi & persetujuan permintaan laptop** |
| Superadmin (`superadmin`) | Semua hak Admin + mengelola akun Admin/Superadmin + **Penandatangan Surat** (Kepala Biro IT) |

Migrasi `0004_rbac_laptop_requests.sql` otomatis menjadikan admin pertama (id terkecil) sebagai Superadmin. Minimal satu Superadmin aktif selalu dijaga.

## Permintaan laptop & surat rekomendasi
1. Dosen/Tendik mengisi form di `/laptop/new` (status kepegawaian, unit, kebutuhan, **alasan** min. 30 karakter, perangkat saat ini, tanggal dibutuhkan).
2. Admin membuka **Permintaan Laptop** (`/admin/laptop`), memilih paket spesifikasi acuan (Standar/Menengah/Tinggi/Kustom, semua kolom bisa diubah), lalu **Simpan spesifikasi**, **Setujui**, atau **Tolak** (wajib alasan). Pemohon mendapat email.
3. Setelah disetujui, Dosen/Tendik mengunduh **surat rekomendasi PDF** (nomor `001/REK-LPT/BTI/XII/2026`) berisi data pemohon, alasan, spesifikasi minimum, watermark **DISETUJUI**, **gambar tanda tangan Kepala Biro IT**, dan **QR** untuk diserahkan ke procurement.
4. Procurement memindai QR, yang membuka `/verifikasi/{kode}` untuk memastikan surat asli.

Sebelum persetujuan pertama, Superadmin wajib mengisi **Penandatangan Surat** (`/admin/letter-settings`): nama & NIP Kepala Biro IT, jabatan, unggah gambar tanda tangan (PNG transparan disarankan), kop, kota, kode nomor surat, dan tujuan surat. Identitas penandatangan disalin ke setiap surat saat disetujui, jadi pergantian Kepala Biro tidak mengubah surat lama. Gambar tanda tangan disimpan di `UPLOAD_DIR/signatures/`.

`FRONTEND_URL` harus berisi alamat publik helpdesk, karena dipakai untuk tautan QR dan email. PDF dibuat langsung di backend Rust (`printpdf` + `qrcode`, font DejaVu Sans di `backend/assets/fonts`), tanpa layanan eksternal.
