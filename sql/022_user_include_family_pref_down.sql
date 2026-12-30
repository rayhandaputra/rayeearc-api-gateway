-- 022_user_include_family_pref_down.sql
ALTER TABLE users
    DROP COLUMN IF EXISTS include_family;
