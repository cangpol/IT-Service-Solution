-- MFA (TOTP) untuk akun pengelola.
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_secret VARCHAR(64);
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_enabled BOOLEAN NOT NULL DEFAULT FALSE;
-- Langkah waktu kode terakhir yang dipakai: satu kode hanya berlaku sekali.
ALTER TABLE users ADD COLUMN IF NOT EXISTS totp_last_step BIGINT;

-- Change management (ITIL).
CREATE TABLE IF NOT EXISTS change_requests (
    id            BIGSERIAL PRIMARY KEY,
    change_number VARCHAR(24)  NOT NULL UNIQUE,
    title         VARCHAR(200) NOT NULL,
    description   TEXT         NOT NULL,
    change_type   VARCHAR(10)  NOT NULL CHECK (change_type IN ('standard', 'normal', 'emergency')),
    risk          VARCHAR(10)  NOT NULL CHECK (risk IN ('low', 'medium', 'high')),
    plan          TEXT         NOT NULL,
    rollback_plan TEXT         NOT NULL,
    scheduled_at  TIMESTAMPTZ,
    status        VARCHAR(12)  NOT NULL DEFAULT 'submitted'
                  CHECK (status IN ('submitted', 'approved', 'rejected', 'implemented', 'failed')),
    problem_id    BIGINT       REFERENCES problems(id) ON DELETE SET NULL,
    requested_by  BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    requester_name VARCHAR(120) NOT NULL,
    approver_name VARCHAR(120),
    decision_note TEXT,
    decided_at    TIMESTAMPTZ,
    result_note   TEXT,
    completed_at  TIMESTAMPTZ,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
