-- 004_glow_notebook_groups_down.sql
-- Rollback migration for 004_glow_notebook_groups.sql

DROP INDEX IF EXISTS idx_glow_notebook_pages_group;

ALTER TABLE glow_notebook_pages
    DROP COLUMN IF EXISTS group_id,
    DROP COLUMN IF EXISTS family_code,
    DROP COLUMN IF EXISTS user_id;

DROP INDEX IF EXISTS idx_glow_notebook_groups_section;
DROP TABLE IF EXISTS glow_notebook_groups;
