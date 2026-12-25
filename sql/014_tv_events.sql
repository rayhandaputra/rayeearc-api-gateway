CREATE TABLE IF NOT EXISTS accounting_tv_events (
    id VARCHAR(32) PRIMARY KEY,
    family_code VARCHAR(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    event_type VARCHAR(32) NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_by_user_id VARCHAR(26) REFERENCES users(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_on TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_accounting_tv_events_family_id
    ON accounting_tv_events(family_code, id);
