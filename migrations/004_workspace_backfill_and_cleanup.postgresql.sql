-- Migration 004: Ensure crm_webhook_receipts has workspace_id, drop static DEFAULT 1,
-- and backfill child records from their parent leads.workspace_id.
BEGIN;

-- 1. Add workspace_id to crm_webhook_receipts if missing (no static default)
ALTER TABLE crm_webhook_receipts
    ADD COLUMN IF NOT EXISTS workspace_id INTEGER REFERENCES workspaces(id);

CREATE INDEX IF NOT EXISTS ix_crm_webhook_receipts_workspace_id
    ON crm_webhook_receipts(workspace_id);

-- 2. Remove any temporary DEFAULT 1 left from manual ALTER TABLE fixes
ALTER TABLE leads ALTER COLUMN workspace_id DROP DEFAULT;
ALTER TABLE lead_scores ALTER COLUMN workspace_id DROP DEFAULT;
ALTER TABLE meeting_summaries ALTER COLUMN workspace_id DROP DEFAULT;
ALTER TABLE conversations ALTER COLUMN workspace_id DROP DEFAULT;
ALTER TABLE crm_webhook_receipts ALTER COLUMN workspace_id DROP DEFAULT;

-- 3. Backfill child tables from their parent lead's workspace_id
UPDATE lead_scores ls
SET workspace_id = l.workspace_id
FROM leads l
WHERE ls.lead_id = l.id
  AND l.workspace_id IS NOT NULL
  AND (ls.workspace_id IS NULL OR ls.workspace_id <> l.workspace_id);

UPDATE meeting_summaries ms
SET workspace_id = l.workspace_id
FROM leads l
WHERE ms.lead_id = l.id
  AND l.workspace_id IS NOT NULL
  AND (ms.workspace_id IS NULL OR ms.workspace_id <> l.workspace_id);

UPDATE conversations c
SET workspace_id = l.workspace_id
FROM leads l
WHERE c.lead_id = l.id
  AND l.workspace_id IS NOT NULL
  AND (c.workspace_id IS NULL OR c.workspace_id <> l.workspace_id);

COMMIT;
