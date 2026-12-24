-- Phase 2: Spendable Cash flag on ASSET COAs & Single Active Opening Balance Constraint
ALTER TABLE accounting_coas
    ADD COLUMN IF NOT EXISTS is_spendable_cash BOOLEAN NOT NULL DEFAULT TRUE;

-- Tabungan Keluarga (coa_06) and Kantong accounts are ASSETs (included in Total Asset / Net Worth)
-- but NOT spendable cash (excluded from Kas & Bank in Dana Aman).
UPDATE accounting_coas
SET is_spendable_cash = FALSE
WHERE id IN ('coa_06', '01MAHEJMCAAN4JFJHYWNR1SM42', '01MAHEP2HQSZVHJV684GYCQK2H')
   OR code IN ('1-1200', '1-6277', '1-7259')
   OR LOWER(name) LIKE '%tabungan%'
   OR LOWER(name) LIKE '%kantong%';

-- Enforce at most ONE active (non-reversed) OPENING_BALANCE journal at a time
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_opening_balance
    ON accounting_ledger_journals (reference_type)
    WHERE reference_type = 'OPENING_BALANCE' AND is_reversed = FALSE;
