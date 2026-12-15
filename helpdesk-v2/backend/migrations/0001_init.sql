-- Skema PostgreSQL Lengkap untuk IT Helpdesk UPITRA v2
-- Mencakup: Auth/RBAC, Tiket, SLA Jam Kerja, Problem Management (RCA/KEDB),
-- Aset IT (CMDB), Hari Libur, Pengumuman Layanan, Knowledge Base, Audit Log, & Blocklist.

CREATE TABLE IF NOT EXISTS users (
    id                   BIGSERIAL PRIMARY KEY,
    username             VARCHAR(60)  NOT NULL UNIQUE,
    email                VARCHAR(190) NOT NULL UNIQUE,
    password_hash        TEXT         NOT NULL,
    full_name            VARCHAR(120) NOT NULL,
    identifier           VARCHAR(40),
    department           VARCHAR(120),
    phone                VARCHAR(30),
    role                 VARCHAR(20)  NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'technician', 'lecturer', 'user')),
    is_active            BOOLEAN      NOT NULL DEFAULT TRUE,
    force_password_reset BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
    id         VARCHAR(64) PRIMARY KEY,
    user_id    BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

CREATE TABLE IF NOT EXISTS auth_logins (
    id         BIGSERIAL PRIMARY KEY,
    identifier VARCHAR(190) NOT NULL,
    ip_address VARCHAR(45)  NOT NULL,
    success    BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS auth_logins_ident_idx ON auth_logins (identifier, created_at);
CREATE INDEX IF NOT EXISTS auth_logins_ip_idx ON auth_logins (ip_address, created_at);

CREATE TABLE IF NOT EXISTS categories (
    id          BIGSERIAL PRIMARY KEY,
    name        VARCHAR(100) NOT NULL UNIQUE,
    description VARCHAR(255),
    is_active   BOOLEAN      NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS sla_policies (
    id                 BIGSERIAL PRIMARY KEY,
    priority           VARCHAR(10) NOT NULL UNIQUE CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    response_minutes   INTEGER     NOT NULL CHECK (response_minutes > 0),
    resolution_minutes INTEGER     NOT NULL CHECK (resolution_minutes >= response_minutes)
);

CREATE TABLE IF NOT EXISTS ticket_counters (
    year        INTEGER PRIMARY KEY,
    last_number INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS problems (
    id             BIGSERIAL PRIMARY KEY,
    problem_number VARCHAR(24)  NOT NULL UNIQUE,
    title          VARCHAR(200) NOT NULL,
    category_id    BIGINT       REFERENCES categories(id) ON DELETE SET NULL,
    status         VARCHAR(20)  NOT NULL DEFAULT 'investigating' CHECK (status IN ('investigating', 'known_error', 'resolved', 'closed')),
    root_cause     TEXT,
    workaround     TEXT,
    permanent_fix  TEXT,
    assigned_to    BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    created_by     VARCHAR(120) NOT NULL,
    resolved_at    TIMESTAMPTZ,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS problems_status_idx ON problems (status);

CREATE TABLE IF NOT EXISTS assets (
    id         BIGSERIAL PRIMARY KEY,
    asset_tag  VARCHAR(50)  NOT NULL UNIQUE,
    name       VARCHAR(150) NOT NULL,
    type       VARCHAR(50)  NOT NULL,
    location   VARCHAR(150) NOT NULL,
    status     VARCHAR(20)  NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'maintenance', 'retired')),
    notes      VARCHAR(255),
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS assets_status_idx ON assets (status);

CREATE TABLE IF NOT EXISTS holidays (
    id           BIGSERIAL PRIMARY KEY,
    holiday_date DATE         NOT NULL UNIQUE,
    name         VARCHAR(150) NOT NULL,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tickets (
    id                   BIGSERIAL PRIMARY KEY,
    ticket_number        VARCHAR(24)  NOT NULL UNIQUE,
    tracking_token_hash  CHAR(64)     NOT NULL,
    title                VARCHAR(200) NOT NULL,
    description          TEXT         NOT NULL,
    category_id          BIGINT       NOT NULL REFERENCES categories(id),
    problem_id           BIGINT       REFERENCES problems(id) ON DELETE SET NULL,
    ticket_type          VARCHAR(20)  NOT NULL DEFAULT 'incident' CHECK (ticket_type IN ('incident', 'service_request')),
    urgency              VARCHAR(10)  NOT NULL DEFAULT 'medium' CHECK (urgency IN ('low', 'medium', 'high')),
    approval_status      VARCHAR(20)  NOT NULL DEFAULT 'not_required' CHECK (approval_status IN ('not_required', 'pending', 'approved', 'rejected')),
    approved_by          VARCHAR(120),
    approved_at          TIMESTAMPTZ,
    approval_note        VARCHAR(255),
    priority             VARCHAR(10)  NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
    status               VARCHAR(20)  NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'pending', 'resolved', 'closed', 'spam')),
    requester_user_id    BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    requester_name       VARCHAR(120) NOT NULL,
    requester_email      VARCHAR(190) NOT NULL,
    requester_phone      VARCHAR(30),
    requester_identifier VARCHAR(40),
    reporter_type        VARCHAR(10)  NOT NULL DEFAULT 'umum' CHECK (reporter_type IN ('dosen', 'umum')),
    location             VARCHAR(150),
    asset_id             BIGINT       REFERENCES assets(id) ON DELETE SET NULL,
    assigned_to          BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    response_due_at      TIMESTAMPTZ,
    resolution_due_at    TIMESTAMPTZ,
    sla_paused_at        TIMESTAMPTZ,
    sla_paused_seconds   INTEGER      NOT NULL DEFAULT 0,
    sla_alerted_at       TIMESTAMPTZ,
    first_response_at    TIMESTAMPTZ,
    resolved_at          TIMESTAMPTZ,
    closed_at            TIMESTAMPTZ,
    is_spam              BOOLEAN      NOT NULL DEFAULT FALSE,
    spam_reason          VARCHAR(255),
    spam_score           INTEGER      NOT NULL DEFAULT 0,
    spam_flags           VARCHAR(255),
    spam_reviewed        BOOLEAN      NOT NULL DEFAULT FALSE,
    submit_ip            VARCHAR(45),
    privacy_accepted_at  TIMESTAMPTZ,
    created_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS tickets_status_idx ON tickets (status);
CREATE INDEX IF NOT EXISTS tickets_priority_idx ON tickets (priority);
CREATE INDEX IF NOT EXISTS tickets_assigned_idx ON tickets (assigned_to);
CREATE INDEX IF NOT EXISTS tickets_requester_idx ON tickets (requester_user_id);
CREATE INDEX IF NOT EXISTS tickets_problem_idx ON tickets (problem_id);
CREATE INDEX IF NOT EXISTS tickets_asset_idx ON tickets (asset_id);
CREATE INDEX IF NOT EXISTS tickets_reporter_type_idx ON tickets (reporter_type);

CREATE TABLE IF NOT EXISTS ticket_messages (
    id          BIGSERIAL PRIMARY KEY,
    ticket_id   BIGINT       NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    user_id     BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    sender_name VARCHAR(120) NOT NULL,
    sender_type VARCHAR(10)  NOT NULL CHECK (sender_type IN ('requester', 'staff')),
    body        TEXT         NOT NULL,
    is_internal BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ticket_messages_ticket_idx ON ticket_messages (ticket_id);

CREATE TABLE IF NOT EXISTS ticket_events (
    id         BIGSERIAL PRIMARY KEY,
    ticket_id  BIGINT       NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    actor_name VARCHAR(120) NOT NULL,
    event      VARCHAR(40)  NOT NULL,
    detail     VARCHAR(500),
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS ticket_events_ticket_idx ON ticket_events (ticket_id);

CREATE TABLE IF NOT EXISTS attachments (
    id            BIGSERIAL PRIMARY KEY,
    ticket_id     BIGINT       NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    message_id    BIGINT       REFERENCES ticket_messages(id) ON DELETE CASCADE,
    original_name VARCHAR(190) NOT NULL,
    stored_name   VARCHAR(80)  NOT NULL,
    mime          VARCHAR(100) NOT NULL,
    size          INTEGER      NOT NULL,
    is_internal   BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS attachments_ticket_idx ON attachments (ticket_id);

CREATE TABLE IF NOT EXISTS feedback (
    id         BIGSERIAL PRIMARY KEY,
    ticket_id  BIGINT      NOT NULL UNIQUE REFERENCES tickets(id) ON DELETE CASCADE,
    rating     SMALLINT    NOT NULL CHECK (rating BETWEEN 1 AND 5),
    comment    VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS kb_articles (
    id           BIGSERIAL PRIMARY KEY,
    title        VARCHAR(200) NOT NULL,
    category     VARCHAR(100) NOT NULL,
    excerpt      VARCHAR(300) NOT NULL,
    body         TEXT         NOT NULL,
    is_published BOOLEAN      NOT NULL DEFAULT TRUE,
    views        INTEGER      NOT NULL DEFAULT 0,
    helpful_yes  INTEGER      NOT NULL DEFAULT 0,
    helpful_no   INTEGER      NOT NULL DEFAULT 0,
    created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS service_announcements (
    id         BIGSERIAL PRIMARY KEY,
    title      VARCHAR(200) NOT NULL,
    message    TEXT         NOT NULL,
    severity   VARCHAR(20)  NOT NULL DEFAULT 'warning' CHECK (severity IN ('info', 'warning', 'critical')),
    is_active  BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by VARCHAR(120) NOT NULL,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS announcements_active_idx ON service_announcements (is_active);

CREATE TABLE IF NOT EXISTS blocklist (
    id         BIGSERIAL PRIMARY KEY,
    type       VARCHAR(10)  NOT NULL CHECK (type IN ('email', 'ip')),
    value      VARCHAR(190) NOT NULL,
    reason     VARCHAR(255),
    created_by VARCHAR(120) NOT NULL,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (type, value)
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id         BIGSERIAL PRIMARY KEY,
    actor_id   BIGINT       REFERENCES users(id) ON DELETE SET NULL,
    actor_name VARCHAR(120) NOT NULL,
    action     VARCHAR(60)  NOT NULL,
    target     VARCHAR(190),
    ip_address VARCHAR(45),
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
