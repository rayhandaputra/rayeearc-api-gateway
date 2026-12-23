-- Personal Family Finance & Budgeting (4-Table Double-Entry Accounting)
-- Replaces legacy glow_money_expenses, glow_money_bills, glow_money_incomes.
-- All monetary values are stored as BIGINT representing IDR integers (no decimals).

BEGIN;

DROP TABLE IF EXISTS glow_money_expenses CASCADE;
DROP TABLE IF EXISTS glow_money_bills CASCADE;
DROP TABLE IF EXISTS glow_money_incomes CASCADE;

-- 1. accounting_groups
CREATE TABLE IF NOT EXISTS accounting_groups (
    id          VARCHAR(26) PRIMARY KEY,
    code        VARCHAR(64) NOT NULL UNIQUE,
    name        VARCHAR(255) NOT NULL,
    type        VARCHAR(16) NOT NULL CHECK (type IN ('ASSET', 'LIABILITY', 'INCOME', 'EXPENSE')),
    meta        JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_on  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    modified_on TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. accounting_coas
CREATE TABLE IF NOT EXISTS accounting_coas (
    id          VARCHAR(26) PRIMARY KEY,
    group_id    VARCHAR(26) NOT NULL REFERENCES accounting_groups(id) ON DELETE RESTRICT,
    code        VARCHAR(32) NOT NULL UNIQUE,
    name        VARCHAR(255) NOT NULL,
    type        VARCHAR(16) NOT NULL CHECK (type IN ('ASSET', 'LIABILITY', 'INCOME', 'EXPENSE')),
    is_active   BOOLEAN NOT NULL DEFAULT TRUE,
    created_on  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    modified_on TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_accounting_coas_group
    ON accounting_coas (group_id, is_active);

-- 3. accounting_ledger_journals
CREATE TABLE IF NOT EXISTS accounting_ledger_journals (
    id             VARCHAR(26) PRIMARY KEY,
    journal_date   DATE NOT NULL,
    reference_type VARCHAR(32) NOT NULL CHECK (
        reference_type IN (
            'AUTO_SALARY',
            'MANUAL_EXPENSE',
            'MANUAL_INCOME',
            'BILL_PAYMENT',
            'SAVINGS_LOAN',
            'DEBT_INSTALLMENT',
            'CC_ROLLOVER'
        )
    ),
    reference_id   VARCHAR(64) NULL,
    period_key     CHAR(7) NOT NULL,
    description    TEXT NOT NULL DEFAULT '',
    recorded_by    VARCHAR(32) NULL,
    created_on     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_auto_salary_period
    ON accounting_ledger_journals (reference_type, period_key)
    WHERE reference_type = 'AUTO_SALARY';
CREATE INDEX IF NOT EXISTS idx_accounting_journals_period
    ON accounting_ledger_journals (period_key, journal_date DESC);

-- 4. accounting_ledger_mutations
CREATE TABLE IF NOT EXISTS accounting_ledger_mutations (
    id         VARCHAR(26) PRIMARY KEY,
    journal_id VARCHAR(26) NOT NULL REFERENCES accounting_ledger_journals(id) ON DELETE CASCADE,
    coa_id     VARCHAR(26) NOT NULL REFERENCES accounting_coas(id) ON DELETE RESTRICT,
    debit      BIGINT NOT NULL DEFAULT 0 CHECK (debit >= 0),
    credit     BIGINT NOT NULL DEFAULT 0 CHECK (credit >= 0),
    note       TEXT NULL,
    CHECK (NOT (debit > 0 AND credit > 0))
);
CREATE INDEX IF NOT EXISTS idx_accounting_mutations_journal
    ON accounting_ledger_mutations (journal_id);
CREATE INDEX IF NOT EXISTS idx_accounting_mutations_coa
    ON accounting_ledger_mutations (coa_id);

COMMIT;
