ALTER TABLE accounting_tv_qr_sessions
    ADD COLUMN IF NOT EXISTS device_name VARCHAR(96),
    ADD COLUMN IF NOT EXISTS last_seen_on TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS revoked_on TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_accounting_tv_qr_family_active
    ON accounting_tv_qr_sessions(family_code, status, revoked_on);
