CREATE TABLE IF NOT EXISTS accounting_budget_adjustments (
    id VARCHAR(32) PRIMARY KEY,
    family_code VARCHAR(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    period_key VARCHAR(7) NOT NULL,
    coa_id VARCHAR(26) NOT NULL REFERENCES accounting_coas(id) ON DELETE CASCADE,
    delta_amount BIGINT NOT NULL,
    reason TEXT NOT NULL,
    source_bill_id VARCHAR(64),
    journal_id VARCHAR(26) REFERENCES accounting_ledger_journals(id) ON DELETE CASCADE,
    created_by_user_id VARCHAR(26) REFERENCES users(id) ON DELETE SET NULL,
    created_on TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_budget_adj_family_period
    ON accounting_budget_adjustments(family_code, period_key, coa_id);
