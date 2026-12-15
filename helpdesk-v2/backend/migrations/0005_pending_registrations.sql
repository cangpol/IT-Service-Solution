-- Pendaftaran mandiri menunggu verifikasi email; akun baru dibuat setelah diverifikasi.
CREATE TABLE IF NOT EXISTS pending_registrations (
    token_hash    VARCHAR(64)  PRIMARY KEY,
    email         VARCHAR(190) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name     VARCHAR(120) NOT NULL,
    identifier    VARCHAR(40)  NOT NULL,
    department    VARCHAR(120) NOT NULL,
    phone         VARCHAR(30),
    expires_at    TIMESTAMPTZ  NOT NULL
);
CREATE INDEX IF NOT EXISTS pending_registrations_email_idx ON pending_registrations (email);
