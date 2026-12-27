ALTER TABLE accounting_coas
    ADD COLUMN IF NOT EXISTS budget_schedule JSONB;
