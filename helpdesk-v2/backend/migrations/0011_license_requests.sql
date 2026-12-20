-- Permintaan lisensi software: hanya akun yang sudah pernah masuk lewat Microsoft.
ALTER TABLE users ADD COLUMN IF NOT EXISTS microsoft_linked BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS license_requests (
    id           BIGSERIAL PRIMARY KEY,
    user_id      BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product      VARCHAR(20)  NOT NULL CHECK (product IN ('windows', 'office365', 'adobe', 'canva', 'capcut', 'other')),
    product_name VARCHAR(80)  NOT NULL,
    reason       TEXT         NOT NULL,
    status       VARCHAR(12)  NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'approved', 'rejected', 'cancelled')),
    admin_note   VARCHAR(1000),
    reviewed_by  BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    decided_at   TIMESTAMPTZ,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
-- Satu permintaan menunggu per produk per orang.
CREATE UNIQUE INDEX IF NOT EXISTS license_requests_pending ON license_requests (user_id, LOWER(product_name)) WHERE status = 'submitted';
