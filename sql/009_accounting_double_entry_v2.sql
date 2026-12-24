-- Phase 1: Double-Entry Accounting v2 Migration
-- Schema-agnostic (runs inside psql --single-transaction).
-- Preserves all historical journals; adds EQUITY, per-mutation owner_scope, idempotency, reversal, and pre-cutoff flags.

-- 1. Allow EQUITY in accounting_groups.type & accounting_coas.type
ALTER TABLE accounting_groups
    DROP CONSTRAINT IF EXISTS accounting_groups_type_check;
ALTER TABLE accounting_groups
    ADD CONSTRAINT accounting_groups_type_check CHECK (
        type IN ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE')
    );

ALTER TABLE accounting_coas
    DROP CONSTRAINT IF EXISTS accounting_coas_type_check;
ALTER TABLE accounting_coas
    ADD CONSTRAINT accounting_coas_type_check CHECK (
        type IN ('ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE')
    );

-- 2. Extend accounting_ledger_mutations with per-line owner_scope & owner_user_id
ALTER TABLE accounting_ledger_mutations
    ADD COLUMN IF NOT EXISTS owner_scope VARCHAR(16) NOT NULL DEFAULT 'SHARED'
        CHECK (owner_scope IN ('HUSBAND', 'WIFE', 'SHARED')),
    ADD COLUMN IF NOT EXISTS owner_user_id VARCHAR(26) NULL REFERENCES users(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_accounting_mutations_owner
    ON accounting_ledger_mutations (owner_scope, owner_user_id);

-- 3. Extend accounting_ledger_journals with idempotency_key, reversal, pre-cutoff, and new reference_types
ALTER TABLE accounting_ledger_journals
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(64) NULL,
    ADD COLUMN IF NOT EXISTS reversed_journal_id VARCHAR(26) NULL REFERENCES accounting_ledger_journals(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS is_reversed BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS is_pre_cutoff BOOLEAN NOT NULL DEFAULT FALSE;

DROP INDEX IF EXISTS uq_auto_salary_period;
CREATE UNIQUE INDEX uq_auto_salary_period
    ON accounting_ledger_journals (reference_type, period_key)
    WHERE reference_type = 'AUTO_SALARY' AND is_reversed = FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS uq_journal_idempotency
    ON accounting_ledger_journals (idempotency_key)
    WHERE idempotency_key IS NOT NULL AND is_reversed = FALSE;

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
            'CC_ROLLOVER',
            'CC_EXPENSE',
            'CC_PAYMENT',
            'OPENING_BALANCE',
            'REVERSAL'
        )
    );

-- 4. Seed EQUITY group + COA (3-1000) and External Installment Liability COA (2-1300)
INSERT INTO accounting_groups (id, code, name, type, meta)
VALUES (
    'grp_10',
    'FAMILY_EQUITY',
    'Ekuitas Keluarga',
    'EQUITY',
    '{"cutoff_date": null}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO accounting_coas (id, group_id, code, name, type, parent_id, monthly_budget, color_hex, sort_order, family_code, fund_holder_user_id, is_family_budget, is_active)
VALUES
    ('coa_22', 'grp_05', '2-1300', 'Kewajiban Cicilan Eksternal', 'LIABILITY', NULL, 0, '#d97736', 70, 'FAM_RAYHAN', NULL, FALSE, TRUE),
    ('coa_23', 'grp_10', '3-1000', 'Ekuitas / Saldo Awal', 'EQUITY', NULL, 0, '#475569', 80, 'FAM_RAYHAN', NULL, FALSE, TRUE)
ON CONFLICT (id) DO NOTHING;

-- 5. Backfill owner_scope & owner_user_id on existing mutations from their COA (NOT recorded_by)
UPDATE accounting_ledger_mutations m
SET
    owner_user_id = CASE
        WHEN c.is_family_budget = TRUE OR c.fund_holder_user_id IS NULL THEN NULL
        ELSE c.fund_holder_user_id
    END,
    owner_scope = CASE
        WHEN c.is_family_budget = TRUE OR c.fund_holder_user_id IS NULL THEN 'SHARED'
        WHEN LOWER(u.member_label) LIKE '%istri%' THEN 'WIFE'
        WHEN LOWER(u.member_label) LIKE '%suami%' THEN 'HUSBAND'
        ELSE 'SHARED'
    END
FROM accounting_coas c
LEFT JOIN users u ON u.id = c.fund_holder_user_id
WHERE m.coa_id = c.id;

-- 6. Migrate Bank Mega & Seabank installments in grp_05.meta.installments to EXTERNAL_INSTALLMENT + coa_22
UPDATE accounting_groups
SET meta = jsonb_set(
    meta,
    '{installments}',
    COALESCE(
        (
            SELECT jsonb_agg(
                CASE
                    WHEN (elem->>'title') ILIKE '%mega%' OR (elem->>'title') ILIKE '%seabank%'
                    THEN elem || '{"kind": "EXTERNAL_INSTALLMENT", "coa_id": "coa_22"}'::jsonb
                    ELSE elem
                END
            )
            FROM jsonb_array_elements(COALESCE(meta->'installments', '[]'::jsonb)) AS elem
        ),
        '[]'::jsonb
    ),
    TRUE
),
modified_on = NOW()
WHERE id = 'grp_05';
