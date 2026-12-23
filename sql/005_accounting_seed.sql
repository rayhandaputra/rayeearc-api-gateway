-- Seed data for Personal Family Finance & Budgeting (4 accounting_* tables)
-- Idempotent via ON CONFLICT DO NOTHING.

BEGIN;

INSERT INTO accounting_groups (id, code, name, type, meta) VALUES
(
    'grp_01',
    'FIXED_SALARY_PKWTT',
    'Gaji Tetap (PKWTT)',
    'INCOME',
    '{
      "payday": 28,
      "auto_post": true,
      "schedules": [
        {"effective_from": "2026-01", "amount": 5497000},
        {"effective_from": "2027-01", "amount": 6045000}
      ]
    }'::jsonb
),
(
    'grp_02',
    'LIQUID_ASSETS',
    'Kas & Bank',
    'ASSET',
    '{"is_default_wallet": true}'::jsonb
),
(
    'grp_03',
    'EXTRA_INCOME',
    'Pendapatan Sampingan',
    'INCOME',
    '{}'::jsonb
),
(
    'grp_04',
    'EXPENSE_GROCERIES',
    'Groceries / Pangan',
    'EXPENSE',
    '{}'::jsonb
),
(
    'grp_05',
    'INTERNAL_DEBT',
    'Hutang Internal',
    'LIABILITY',
    '{"installments": []}'::jsonb
),
(
    'grp_06',
    'CREDIT_CARD_LIMIT',
    'Kartu Kredit (Uang Panas)',
    'LIABILITY',
    '{"is_hot_money": true, "exclude_from_net_worth": true, "total_credit_limit": 10000000, "billing_date": 15, "due_date": 5}'::jsonb
),
(
    'grp_07',
    'EXPENSE_FINANCE_FEES',
    'Biaya Admin / Fee',
    'EXPENSE',
    '{}'::jsonb
),
(
    'grp_08',
    'EXPENSE_BILLS',
    'Tagihan Rutin',
    'EXPENSE',
    '{"bills": []}'::jsonb
),
(
    'grp_09',
    'EXPENSE_LIFESTYLE',
    'Transport & Lainnya',
    'EXPENSE',
    '{}'::jsonb
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO accounting_coas (id, group_id, code, name, type, is_active) VALUES
('coa_01', 'grp_02', '1-1100', 'Bank Payroll (Suami)', 'ASSET', TRUE),
('coa_02', 'grp_01', '4-1100', 'Gaji Tetap (PKWTT)', 'INCOME', TRUE),
('coa_03', 'grp_03', '4-1200', 'Pendapatan Lainnya', 'INCOME', TRUE),
('coa_04', 'grp_03', '4-1300', 'Pendapatan Diskon / Promo', 'INCOME', TRUE),
('coa_05', 'grp_04', '5-1100', 'Belanja Beras (Groceries)', 'EXPENSE', TRUE),
('coa_06', 'grp_02', '1-1200', 'Tabungan Keluarga', 'ASSET', TRUE),
('coa_07', 'grp_05', '2-1100', 'Hutang ke Tabungan', 'LIABILITY', TRUE),
('coa_08', 'grp_06', '2-1200', 'Kartu Kredit (Limit / Tagihan)', 'LIABILITY', TRUE),
('coa_09', 'grp_07', '5-1900', 'Biaya Admin / Fee Gestun', 'EXPENSE', TRUE),
('coa_10', 'grp_08', '5-1200', 'Listrik, Air & Internet', 'EXPENSE', TRUE),
('coa_11', 'grp_08', '5-1300', 'Sewa / Hunian', 'EXPENSE', TRUE),
('coa_12', 'grp_09', '5-1400', 'Transport & Bensin', 'EXPENSE', TRUE),
('coa_13', 'grp_09', '5-1500', 'Kebutuhan Lainnya', 'EXPENSE', TRUE)
ON CONFLICT (id) DO NOTHING;

COMMIT;
