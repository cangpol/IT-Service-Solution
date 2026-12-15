-- Akun hanya Superadmin, Admin, Teknisi. Pelapor & pemohon laptop tidak lagi punya akun.
-- Akun lama dinonaktifkan (tidak dihapus) agar riwayat tetap utuh.
DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE role IN ('user', 'lecturer'));
UPDATE users SET is_active = FALSE, updated_at = NOW() WHERE role IN ('user', 'lecturer') AND is_active;

-- Persetujuan Admin atas hasil perbaikan teknisi untuk kategori tertentu.
ALTER TABLE tickets DROP CONSTRAINT IF EXISTS tickets_status_check;
ALTER TABLE tickets ADD CONSTRAINT tickets_status_check
    CHECK (status IN ('open', 'in_progress', 'pending', 'review', 'resolved', 'closed', 'spam'));
ALTER TABLE categories ADD COLUMN IF NOT EXISTS needs_approval BOOLEAN NOT NULL DEFAULT FALSE;
UPDATE categories SET needs_approval = TRUE
WHERE name ILIKE '%internet%' OR name ILIKE '%wifi%' OR name ILIKE '%website%';

ALTER TABLE kb_articles ADD COLUMN IF NOT EXISTS author VARCHAR(120);

ALTER TABLE laptop_requests ADD COLUMN IF NOT EXISTS tracking_token_hash CHAR(64);
ALTER TABLE laptop_requests ALTER COLUMN spec_tier TYPE VARCHAR(100);
UPDATE laptop_requests SET spec_tier = CASE spec_tier
    WHEN 'standar' THEN 'Standar (administrasi & pengajaran)'
    WHEN 'menengah' THEN 'Menengah (riset & multitasking)'
    WHEN 'tinggi' THEN 'Tinggi (multimedia & pemrograman)'
    WHEN 'kustom' THEN NULL
    ELSE spec_tier END;

-- Master data spesifikasi laptop. Isinya disalin ke permintaan, jadi ubah/hapus tidak mengubah surat lama.
CREATE TABLE IF NOT EXISTS laptop_specs (
    id         BIGSERIAL PRIMARY KEY,
    name       VARCHAR(100) NOT NULL UNIQUE,
    cpu        VARCHAR(160) NOT NULL,
    ram        VARCHAR(80)  NOT NULL,
    storage    VARCHAR(80)  NOT NULL,
    display    VARCHAR(120) NOT NULL,
    gpu        VARCHAR(120),
    os         VARCHAR(120) NOT NULL,
    other      VARCHAR(1000),
    budget     BIGINT       CHECK (budget IS NULL OR budget >= 0),
    is_active  BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
INSERT INTO laptop_specs (name, cpu, ram, storage, display, gpu, os, other) VALUES
    ('Standar (administrasi & pengajaran)', 'Intel Core i5 / AMD Ryzen 5 generasi terbaru', '8 GB DDR4/DDR5', 'SSD NVMe 512 GB', '14 inci Full HD (1920x1080)', 'Grafis terintegrasi', 'Windows 11 Pro (lisensi resmi)', E'Wi-Fi 6, webcam HD, port HDMI & USB-C\nGaransi resmi minimal 2 tahun'),
    ('Menengah (riset & multitasking)', 'Intel Core i7 / AMD Ryzen 7 generasi terbaru', '16 GB DDR5', 'SSD NVMe 512 GB - 1 TB', '14-15,6 inci Full HD IPS', 'Grafis terintegrasi (Iris Xe / Radeon)', 'Windows 11 Pro (lisensi resmi)', E'Wi-Fi 6, webcam HD, port HDMI & USB-C\nGaransi resmi minimal 2 tahun'),
    ('Tinggi (multimedia & pemrograman)', 'Intel Core i7/i9 / AMD Ryzen 7/9 seri H', '32 GB DDR5', 'SSD NVMe 1 TB', '15,6-16 inci QHD, 100% sRGB', 'GPU diskrit NVIDIA RTX 4060 8 GB atau setara', 'Windows 11 Pro (lisensi resmi)', E'Wi-Fi 6E, webcam HD, port HDMI & USB-C/Thunderbolt\nGaransi resmi minimal 2 tahun')
ON CONFLICT (name) DO NOTHING;
