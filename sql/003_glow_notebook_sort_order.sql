-- Add sort_order column to glow_notebook_pages for page ordering within categories
ALTER TABLE glow_notebook_pages
    ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_glow_notebook_pages_sort_order
    ON glow_notebook_pages (sort_order)
    WHERE deleted = FALSE;
