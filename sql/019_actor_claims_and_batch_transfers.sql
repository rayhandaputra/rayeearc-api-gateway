ALTER TABLE users
    ADD COLUMN IF NOT EXISTS google_email varchar(255);

CREATE TABLE IF NOT EXISTS accounting_transfer_batches (
    id varchar(32) PRIMARY KEY,
    family_code varchar(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    period_key varchar(7) NOT NULL,
    from_coa_id varchar(26) NOT NULL REFERENCES accounting_coas(id) ON DELETE RESTRICT,
    to_coa_id varchar(26) NOT NULL REFERENCES accounting_coas(id) ON DELETE RESTRICT,
    recipient_user_id varchar(26) REFERENCES users(id) ON DELETE SET NULL,
    journal_id varchar(26) NOT NULL REFERENCES accounting_ledger_journals(id) ON DELETE CASCADE,
    total_amount bigint NOT NULL,
    items_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    note text,
    created_by_user_id varchar(26) REFERENCES users(id) ON DELETE SET NULL,
    created_on timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_transfer_batches_family_period
    ON accounting_transfer_batches(family_code, period_key, created_on);

CREATE TABLE IF NOT EXISTS accounting_actor_claims (
    id varchar(32) PRIMARY KEY,
    family_code varchar(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    period_key varchar(7) NOT NULL,
    debtor_user_id varchar(26) REFERENCES users(id) ON DELETE SET NULL,
    debtor_label varchar(64) NOT NULL,
    creditor_scope varchar(32) NOT NULL,
    creditor_label varchar(64) NOT NULL,
    source_journal_id varchar(26) REFERENCES accounting_ledger_journals(id) ON DELETE SET NULL,
    source_bill_id varchar(64),
    target_budget_coa_id varchar(26) REFERENCES accounting_coas(id) ON DELETE SET NULL,
    title varchar(255) NOT NULL,
    amount bigint NOT NULL,
    status varchar(24) NOT NULL DEFAULT 'DRAFT',
    pic_user_id varchar(26) REFERENCES users(id) ON DELETE SET NULL,
    note text,
    settled_on timestamptz,
    created_on timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_actor_claims_family_period
    ON accounting_actor_claims(family_code, period_key, status);
