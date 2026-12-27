CREATE TABLE IF NOT EXISTS money_feature_notes (
    id VARCHAR(32) PRIMARY KEY,
    family_code VARCHAR(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    title VARCHAR(255) NOT NULL,
    detail TEXT,
    category VARCHAR(64) NOT NULL DEFAULT 'Keuangan',
    is_done BOOLEAN NOT NULL DEFAULT FALSE,
    created_by_user_id VARCHAR(26) REFERENCES users(id) ON DELETE SET NULL,
    created_on TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    modified_on TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_money_feature_notes_family
    ON money_feature_notes(family_code, is_done, created_on DESC);
