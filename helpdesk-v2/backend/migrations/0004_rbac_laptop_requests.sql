-- RBAC 5 peran (Superadmin, Admin, Teknisi, Dosen/Tendik, Mahasiswa) dan
-- alur permintaan laptop Dosen/Tendik -> verifikasi spesifikasi & persetujuan Admin
-- -> surat rekomendasi PDF bertanda tangan Kepala Biro IT.

ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check
    CHECK (role IN ('superadmin', 'admin', 'technician', 'lecturer', 'user'));

-- Instalasi lama: admin pertama (id terkecil) menjadi Superadmin bila belum ada.
UPDATE users SET role = 'superadmin', updated_at = NOW()
WHERE id = (SELECT MIN(id) FROM users WHERE role = 'admin')
  AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'superadmin');

CREATE TABLE IF NOT EXISTS laptop_requests (
    id                   BIGSERIAL PRIMARY KEY,
    request_number       VARCHAR(24)  NOT NULL UNIQUE,
    user_id              BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    -- Identitas pemohon disalin saat pengajuan agar surat tetap utuh walau akun berubah/dihapus.
    requester_name       VARCHAR(120) NOT NULL,
    requester_email      VARCHAR(190) NOT NULL,
    requester_identifier VARCHAR(40),
    department           VARCHAR(120) NOT NULL,
    staff_type           VARCHAR(10)  NOT NULL CHECK (staff_type IN ('dosen', 'tendik')),
    usage_type           VARCHAR(30)  NOT NULL,
    reason               TEXT         NOT NULL,
    current_device       VARCHAR(255),
    needed_by            DATE,
    status               VARCHAR(20)  NOT NULL DEFAULT 'submitted'
                         CHECK (status IN ('submitted', 'verified', 'approved', 'rejected', 'cancelled')),
    -- Spesifikasi yang ditetapkan Admin.
    spec_tier            VARCHAR(20),
    spec_cpu             VARCHAR(160),
    spec_ram             VARCHAR(80),
    spec_storage         VARCHAR(80),
    spec_display         VARCHAR(120),
    spec_gpu             VARCHAR(120),
    spec_os              VARCHAR(120),
    spec_other           TEXT,
    spec_budget          BIGINT       CHECK (spec_budget IS NULL OR spec_budget >= 0),
    admin_note           TEXT,
    reviewed_by          BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    reviewed_by_name     VARCHAR(120),
    verified_at          TIMESTAMPTZ,
    decided_at           TIMESTAMPTZ,
    -- Surat rekomendasi (terisi saat disetujui). Penandatangan disalin agar surat lama tidak berubah.
    letter_number        VARCHAR(60),
    letter_year          INTEGER,
    letter_seq           INTEGER,
    verify_code          VARCHAR(32)  UNIQUE,
    signer_name          VARCHAR(120),
    signer_nip           VARCHAR(40),
    signer_title         VARCHAR(160),
    signer_signature     VARCHAR(120),
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (letter_year, letter_seq)
);
CREATE INDEX IF NOT EXISTS laptop_requests_user_idx ON laptop_requests (user_id);
CREATE INDEX IF NOT EXISTS laptop_requests_status_idx ON laptop_requests (status);

-- Pengaturan aplikasi sederhana (kunci-nilai), dipakai untuk identitas penandatangan & kop surat.
CREATE TABLE IF NOT EXISTS app_settings (
    key        VARCHAR(60) PRIMARY KEY,
    value      TEXT        NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
INSERT INTO app_settings (key, value) VALUES
    ('letter.org_name', 'Universitas Pignatelli Triputra'),
    ('letter.unit_name', 'Biro Teknologi Informasi'),
    ('letter.org_address', ''),
    ('letter.city', 'Surakarta'),
    ('letter.recipient', 'Kepala Bagian Pengadaan (Procurement)'),
    ('letter.code', 'REK-LPT/BTI'),
    ('letter.signer_name', ''),
    ('letter.signer_nip', ''),
    ('letter.signer_title', 'Kepala Biro Teknologi Informasi'),
    ('letter.signer_signature', '')
ON CONFLICT (key) DO NOTHING;
