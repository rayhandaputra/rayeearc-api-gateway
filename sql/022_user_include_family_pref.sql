-- 022_user_include_family_pref.sql
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS include_family BOOLEAN NOT NULL DEFAULT FALSE;
