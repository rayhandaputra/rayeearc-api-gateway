-- Multi-Actor Family Finance: users, family_code, fund_holder_user_id, and INTERNAL_ALLOWANCE
-- All column names strictly in English; member_label is free-text (e.g. 'Suami', 'Istri').

BEGIN;

-- 1. users table
CREATE TABLE IF NOT EXISTS users (
    id            VARCHAR(26) PRIMARY KEY,
    email         VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name          VARCHAR(120) NOT NULL,
    member_label  VARCHAR(64) NOT NULL DEFAULT 'Member',
    family_code   VARCHAR(32) NOT NULL,
    is_family_admin BOOLEAN NOT NULL DEFAULT FALSE,
    tv_pin        VARCHAR(16) NULL,
    is_active     BOOLEAN NOT NULL DEFAULT TRUE,
    created_on    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    modified_on   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_users_family_code
    ON users (family_code, is_active);

-- 2. Extend accounting_coas with fund_holder_user_id, is_family_budget, and family_code
ALTER TABLE accounting_coas
    ADD COLUMN IF NOT EXISTS family_code VARCHAR(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    ADD COLUMN IF NOT EXISTS fund_holder_user_id VARCHAR(26) NULL REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_family_budget BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_accounting_coas_holder
    ON accounting_coas (family_code, fund_holder_user_id, is_active);

-- 3. Extend accounting_ledger_journals with family_code, recorded_by_user_id, and INTERNAL_ALLOWANCE
ALTER TABLE accounting_ledger_journals
    ADD COLUMN IF NOT EXISTS family_code VARCHAR(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    ADD COLUMN IF NOT EXISTS recorded_by_user_id VARCHAR(26) NULL REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_journals_family_period
    ON accounting_ledger_journals (family_code, period_key, journal_date DESC);

ALTER TABLE accounting_ledger_journals
    DROP CONSTRAINT IF EXISTS accounting_ledger_journals_reference_type_check;

ALTER TABLE accounting_ledger_journals
    ADD CONSTRAINT accounting_ledger_journals_reference_type_check CHECK (
        reference_type IN (
            'AUTO_SALARY',
            'MANUAL_EXPENSE',
            'MANUAL_INCOME',
            'SAVINGS_TRANSFER',
            'INTERNAL_ALLOWANCE',
            'BILL_PAYMENT',
            'SAVINGS_LOAN',
            'DEBT_INSTALLMENT',
            'CC_ROLLOVER'
        )
    );

COMMIT;
