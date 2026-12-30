-- 021_income_plans_and_cycle_control_down.sql
DROP TABLE IF EXISTS accounting_income_plans;
ALTER TABLE accounting_coas
    DROP COLUMN IF EXISTS default_wallet_coa_id;
