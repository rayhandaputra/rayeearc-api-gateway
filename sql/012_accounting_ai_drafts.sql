CREATE TABLE IF NOT EXISTS accounting_ai_drafts (
    id VARCHAR(32) PRIMARY KEY,
    family_code VARCHAR(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    created_by_user_id VARCHAR(26) REFERENCES users(id) ON DELETE SET NULL,
    status VARCHAR(16) NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'SAVING', 'SAVED', 'CANCELLED')),
    payload JSONB NOT NULL,
    journal_id VARCHAR(26) REFERENCES accounting_ledger_journals(id) ON DELETE SET NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed_on TIMESTAMPTZ,
    created_on TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    modified_on TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_accounting_ai_drafts_status
    ON accounting_ai_drafts(status, expires_at);
