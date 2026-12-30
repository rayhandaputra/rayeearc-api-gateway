-- 021_income_plans_and_cycle_control.sql
-- Relational Income Control & Cycle Planning (eliminating hardcoded/single-core salary dependency)

ALTER TABLE accounting_coas
    ADD COLUMN IF NOT EXISTS default_wallet_coa_id VARCHAR(26);

CREATE TABLE IF NOT EXISTS accounting_income_plans (
    id VARCHAR(32) PRIMARY KEY,
    family_code VARCHAR(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    period_key CHAR(7) NOT NULL,
    coa_id VARCHAR(26) NOT NULL REFERENCES accounting_coas(id) ON DELETE RESTRICT,
    title VARCHAR(160) NOT NULL,
    planned_amount BIGINT NOT NULL DEFAULT 0,
    received_amount BIGINT NOT NULL DEFAULT 0,
    expected_date DATE,
    holder_user_id VARCHAR(26) REFERENCES users(id) ON DELETE SET NULL,
    target_wallet_coa_id VARCHAR(26) REFERENCES accounting_coas(id) ON DELETE SET NULL,
    is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
    recurring_day INTEGER NOT NULL DEFAULT 28,
    status VARCHAR(16) NOT NULL DEFAULT 'PROJECTED',
    linked_journal_id VARCHAR(26) REFERENCES accounting_ledger_journals(id) ON DELETE SET NULL,
    deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_on TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    modified_on TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_income_plans_family_period
    ON accounting_income_plans (family_code, period_key, deleted);

CREATE INDEX IF NOT EXISTS idx_income_plans_holder
    ON accounting_income_plans (family_code, holder_user_id, period_key);

-- Backfill default_wallet_coa_id on salary COA & holder from existing payroll/asset COA if null
UPDATE accounting_coas
SET
    default_wallet_coa_id = COALESCE(default_wallet_coa_id, (
        SELECT id FROM accounting_coas WHERE type = 'ASSET' AND is_active = TRUE ORDER BY sort_order ASC LIMIT 1
    )),
    fund_holder_user_id = COALESCE(
        fund_holder_user_id,
        (SELECT fund_holder_user_id FROM accounting_coas WHERE type = 'ASSET' AND is_active = TRUE ORDER BY sort_order ASC LIMIT 1)
    )
WHERE type = 'INCOME' AND (
    default_wallet_coa_id IS NULL
    OR NOT EXISTS (SELECT 1 FROM accounting_coas a WHERE a.id = accounting_coas.default_wallet_coa_id)
);
