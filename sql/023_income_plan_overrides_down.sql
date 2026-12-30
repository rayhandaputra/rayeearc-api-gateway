-- 023_income_plan_overrides_down.sql
ALTER TABLE accounting_income_plans
    DROP COLUMN IF EXISTS overrides_json;
