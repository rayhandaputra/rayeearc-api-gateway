-- 023_income_plan_overrides.sql
ALTER TABLE accounting_income_plans
    ADD COLUMN IF NOT EXISTS overrides_json JSONB NOT NULL DEFAULT '[]'::jsonb;
