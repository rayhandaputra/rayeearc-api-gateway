-- 004_glow_notebook_groups.sql
-- Adds hierarchical groups (max 2 levels: Grup > Sub grup) and family/user scoping to Glow Notebook.
-- Safe for existing notes: all existing rows in glow_notebook_pages remain in their original category with group_id = NULL.

CREATE TABLE IF NOT EXISTS glow_notebook_groups (
    id          VARCHAR(26) PRIMARY KEY,
    created_on  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    modified_on TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    deleted     BOOLEAN NOT NULL DEFAULT FALSE,
    checksum    VARCHAR(64) NOT NULL,
    section     VARCHAR(64) NOT NULL DEFAULT 'General',
    parent_id   VARCHAR(26) REFERENCES glow_notebook_groups(id) ON DELETE SET NULL,
    name        VARCHAR(120) NOT NULL,
    sort_order  INTEGER NOT NULL DEFAULT 0,
    family_code VARCHAR(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    user_id     VARCHAR(26)
);

CREATE INDEX IF NOT EXISTS idx_glow_notebook_groups_section
    ON glow_notebook_groups (family_code, section, parent_id, sort_order)
    WHERE deleted = FALSE;

ALTER TABLE glow_notebook_pages
    ADD COLUMN IF NOT EXISTS group_id VARCHAR(26) REFERENCES glow_notebook_groups(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS family_code VARCHAR(32) NOT NULL DEFAULT 'FAM_RAYHAN',
    ADD COLUMN IF NOT EXISTS user_id VARCHAR(26);

CREATE INDEX IF NOT EXISTS idx_glow_notebook_pages_group
    ON glow_notebook_pages (family_code, category, group_id, sort_order)
    WHERE deleted = FALSE;
