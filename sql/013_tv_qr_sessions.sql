CREATE TABLE IF NOT EXISTS accounting_tv_qr_sessions (
    id VARCHAR(32) PRIMARY KEY,
    secret_hash VARCHAR(64) NOT NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'CONSUMED', 'EXPIRED')),
    family_code VARCHAR(32),
    approved_by_user_id VARCHAR(26) REFERENCES users(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    approved_on TIMESTAMPTZ,
    consumed_on TIMESTAMPTZ,
    created_on TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_accounting_tv_qr_status
    ON accounting_tv_qr_sessions(status, expires_at);
