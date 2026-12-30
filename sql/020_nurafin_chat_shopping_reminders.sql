CREATE TABLE IF NOT EXISTS accounting_chat_messages (
    id varchar(32) PRIMARY KEY,
    family_code varchar(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    user_id varchar(26) REFERENCES users(id) ON DELETE SET NULL,
    role varchar(16) NOT NULL,
    content text NOT NULL DEFAULT '',
    draft_id varchar(32),
    journal_id varchar(26),
    period_key varchar(7) NOT NULL,
    chat_date varchar(10) NOT NULL,
    created_on timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_family_date
    ON accounting_chat_messages(family_code, chat_date, created_on);

CREATE TABLE IF NOT EXISTS money_weekly_shopping_plans (
    id varchar(32) PRIMARY KEY,
    family_code varchar(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    user_id varchar(26) REFERENCES users(id) ON DELETE SET NULL,
    period_key varchar(7) NOT NULL,
    week_label varchar(64) NOT NULL,
    title varchar(160) NOT NULL,
    items_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    budget_mappings_json jsonb NOT NULL DEFAULT '[]'::jsonb,
    created_on timestamptz NOT NULL DEFAULT now(),
    modified_on timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_shopping_plans_family_period
    ON money_weekly_shopping_plans(family_code, period_key, created_on);

CREATE TABLE IF NOT EXISTS money_custom_reminders (
    id varchar(32) PRIMARY KEY,
    family_code varchar(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    user_id varchar(26) REFERENCES users(id) ON DELETE SET NULL,
    title varchar(255) NOT NULL,
    remind_at timestamptz NOT NULL,
    enable_alarm boolean NOT NULL DEFAULT true,
    enable_push boolean NOT NULL DEFAULT true,
    is_done boolean NOT NULL DEFAULT false,
    created_on timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_custom_reminders_family_time
    ON money_custom_reminders(family_code, is_done, remind_at);
