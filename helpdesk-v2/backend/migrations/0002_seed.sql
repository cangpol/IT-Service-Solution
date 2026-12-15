-- Data Awal (Kategori, Kebijakan SLA, & Artikel Knowledge Base)

INSERT INTO categories (name, description, is_active) VALUES
    ('Jaringan & Internet', 'Wi-Fi, LAN, VPN, koneksi lambat/putus', TRUE),
    ('Wifi Lemot / Tidak Stabil', 'Wi-Fi lambat, putus-putus, sinyal lemah, atau tidak bisa tersambung', TRUE),
    ('Akses Website Terkendala', 'Website atau layanan online tertentu tidak bisa dibuka atau terblokir', TRUE),
    ('Proyektor & Peralatan Kelas', 'Proyektor, layar, mikrofon, atau perangkat ruang kelas', TRUE),
    ('Perangkat Keras', 'Komputer, laptop, printer, proyektor', TRUE),
    ('Perangkat Lunak', 'Instalasi, lisensi, error aplikasi', TRUE),
    ('Akun & Email', 'Reset password, akses akun, email kampus', TRUE),
    ('Sistem Informasi', 'SIAKAD, e-learning, portal kampus', TRUE),
    ('Lainnya', 'Permintaan layanan IT lain', TRUE)
ON CONFLICT (name) DO NOTHING;

INSERT INTO sla_policies (priority, response_minutes, resolution_minutes) VALUES
    ('critical', 30, 240),
    ('high', 60, 480),
    ('medium', 240, 1440),
    ('low', 480, 4320)
ON CONFLICT (priority) DO NOTHING;

INSERT INTO kb_articles (title, category, excerpt, body, is_published)
SELECT * FROM (VALUES
    ('Cara menyambungkan Wi-Fi kampus', 'Jaringan & Internet', 'Langkah singkat menyambung ke jaringan Wi-Fi kampus.', E'1. Aktifkan Wi-Fi pada perangkat.\n2. Pilih jaringan kampus.\n3. Masuk dengan akun kampus Anda.\n4. Jika gagal, lupakan jaringan lalu sambungkan ulang.', TRUE),
    ('Lupa password akun kampus', 'Akun & Email', 'Cara memulihkan akses akun kampus.', 'Buat tiket kategori Akun & Email dengan menyertakan NIM/NIP. Tim IT akan memverifikasi identitas Anda sebelum mengatur ulang password.', TRUE),
    ('Printer tidak mau mencetak', 'Perangkat Keras', 'Pemeriksaan dasar sebelum membuat tiket.', E'1. Pastikan printer menyala dan kabel/jaringan terhubung.\n2. Hapus antrean cetak.\n3. Restart printer dan komputer.\n4. Jika masih gagal, buat tiket.', TRUE)
) AS v(title, category, excerpt, body, is_published)
WHERE NOT EXISTS (SELECT 1 FROM kb_articles LIMIT 1);
