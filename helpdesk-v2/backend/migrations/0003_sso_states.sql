-- Tabel state sementara untuk proteksi CSRF pada OAuth2 / SSO Office 365
CREATE TABLE IF NOT EXISTS oauth_states (
    state      VARCHAR(64) PRIMARY KEY,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
