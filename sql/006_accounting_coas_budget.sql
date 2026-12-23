-- Master Category CRUD & Recursive Monthly Budgeting
-- Extends accounting_coas with parent_id, monthly_budget, color_hex, sort_order.

BEGIN;

ALTER TABLE accounting_coas
    ADD COLUMN IF NOT EXISTS parent_id VARCHAR(26) NULL REFERENCES accounting_coas(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS monthly_budget BIGINT NOT NULL DEFAULT 0 CHECK (monthly_budget >= 0),
    ADD COLUMN IF NOT EXISTS color_hex VARCHAR(16) NOT NULL DEFAULT '#6B7280',
    ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_accounting_coas_parent
    ON accounting_coas (parent_id, is_active, sort_order);

-- Update colors on existing COAs
UPDATE accounting_coas SET color_hex = '#3f8f5f', sort_order = 10 WHERE id = 'coa_05';
UPDATE accounting_coas SET color_hex = '#7a5fd0', sort_order = 20 WHERE id = 'coa_10';
UPDATE accounting_coas SET color_hex = '#3d6fb2', sort_order = 30 WHERE id = 'coa_11';
UPDATE accounting_coas SET color_hex = '#d95c2e', sort_order = 40 WHERE id = 'coa_12';
UPDATE accounting_coas SET color_hex = '#8b817c', sort_order = 50 WHERE id = 'coa_13';
UPDATE accounting_coas SET color_hex = '#d97736', sort_order = 60 WHERE id = 'coa_09';

-- Seed Recursive Budget Examples
INSERT INTO accounting_coas (id, group_id, code, name, type, parent_id, monthly_budget, color_hex, sort_order, is_active) VALUES
('coa_14', 'grp_09', '5-2100', 'Bensin', 'EXPENSE', NULL, 400000, '#d95c2e', 41, TRUE),
('coa_15', 'grp_08', '5-3000', 'Internet', 'EXPENSE', NULL, 0, '#7a5fd0', 21, TRUE),
('coa_16', 'grp_08', '5-3100', 'WiFi Rumah', 'EXPENSE', 'coa_15', 100000, '#7a5fd0', 22, TRUE),
('coa_17', 'grp_08', '5-3200', 'Kuota HP Suami', 'EXPENSE', 'coa_15', 30000, '#6366f1', 23, TRUE),
('coa_18', 'grp_08', '5-3300', 'Kuota HP Istri', 'EXPENSE', 'coa_15', 30000, '#ec4899', 24, TRUE)
ON CONFLICT (id) DO NOTHING;

COMMIT;
