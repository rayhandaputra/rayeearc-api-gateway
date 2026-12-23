-- Routine Savings Transfer, External Installments fallback COA, and Savings Goal target
BEGIN;

-- 1. Ensure accounting_ledger_journals.reference_type allows SAVINGS_TRANSFER
ALTER TABLE accounting_ledger_journals
    DROP CONSTRAINT IF EXISTS accounting_ledger_journals_reference_type_check;

ALTER TABLE accounting_ledger_journals
    ADD CONSTRAINT accounting_ledger_journals_reference_type_check CHECK (
        reference_type IN (
            'AUTO_SALARY',
            'MANUAL_EXPENSE',
            'MANUAL_INCOME',
            'SAVINGS_TRANSFER',
            'BILL_PAYMENT',
            'SAVINGS_LOAN',
            'DEBT_INSTALLMENT',
            'CC_ROLLOVER'
        )
    );

-- 2. Set default monthly savings target on Tabungan Keluarga (coa_06)
UPDATE accounting_coas
SET monthly_budget = 1000000, color_hex = '#3f8f5f'
WHERE id = 'coa_06' AND monthly_budget = 0;

-- 3. Seed fallback COA for external installments / obligations
INSERT INTO accounting_coas (id, group_id, code, name, type, parent_id, monthly_budget, color_hex, sort_order, is_active)
VALUES ('coa_19', 'grp_08', '5-4000', 'Cicilan / Kewajiban', 'EXPENSE', NULL, 0, '#d97736', 55, TRUE)
ON CONFLICT (id) DO NOTHING;

COMMIT;
