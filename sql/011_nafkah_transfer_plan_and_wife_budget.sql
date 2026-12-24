-- Phase 2 Adjustment: Convert Nafkah Istri (coa_12) from Expense Budget into Planned Internal Transfer
-- and set Kebutuhan Pribadi Istri (coa_21) budget to 1.000.000 without deleting any account or historical data.

-- 1. Zero out coa_12 monthly_budget so it is NOT counted in expense budgets (keep coa_12 active for history)
UPDATE accounting_coas
SET monthly_budget = 0,
    modified_on = NOW()
WHERE id = 'coa_12';

-- 2. Set Kebutuhan Pribadi Istri (coa_21) monthly_budget = 1.000.000
UPDATE accounting_coas
SET monthly_budget = 1000000,
    modified_on = NOW()
WHERE id = 'coa_21';

-- 3. Store planned internal transfer (Nafkah Istri -> Dompet Istri coa_20) in grp_02 (LIQUID_ASSETS) meta
UPDATE accounting_groups
SET meta = jsonb_set(
        COALESCE(meta, '{}'::jsonb),
        '{planned_transfers}',
        '[{"id":"trf_nafkah_istri","title":"Nafkah Istri","source_coa_id":"coa_01","target_coa_id":"coa_20","amount":1000000,"legacy_coa_id":"coa_12"}]'::jsonb,
        true
    ),
    modified_on = NOW()
WHERE id = 'grp_02';
