-- Apply once, and only to an isolated SQLite COPY. SQLite does not support
-- ADD COLUMN IF NOT EXISTS, so verify the columns are absent before running.
BEGIN;

CREATE TABLE IF NOT EXISTS accounts (
    id INTEGER PRIMARY KEY,
    provider VARCHAR(32) NOT NULL,
    provider_subject VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_accounts_provider_subject UNIQUE (provider, provider_subject)
);
CREATE TABLE IF NOT EXISTS workspaces (
    id INTEGER PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    owner_account_id INTEGER NOT NULL REFERENCES accounts(id),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS workspace_memberships (
    id INTEGER PRIMARY KEY,
    workspace_id INTEGER NOT NULL REFERENCES workspaces(id),
    account_id INTEGER NOT NULL REFERENCES accounts(id),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_workspace_membership UNIQUE (workspace_id, account_id)
);

ALTER TABLE leads ADD COLUMN workspace_id INTEGER REFERENCES workspaces(id);
ALTER TABLE company_analysis ADD COLUMN workspace_id INTEGER REFERENCES workspaces(id);
ALTER TABLE outreach_plans ADD COLUMN workspace_id INTEGER REFERENCES workspaces(id);
ALTER TABLE lead_scores ADD COLUMN workspace_id INTEGER REFERENCES workspaces(id);
ALTER TABLE crm_sync_logs ADD COLUMN workspace_id INTEGER REFERENCES workspaces(id);
ALTER TABLE activity_logs ADD COLUMN workspace_id INTEGER REFERENCES workspaces(id);
ALTER TABLE crm_webhook_events ADD COLUMN workspace_id INTEGER REFERENCES workspaces(id);
ALTER TABLE hubspot_import_runs ADD COLUMN workspace_id INTEGER REFERENCES workspaces(id);
ALTER TABLE conversations ADD COLUMN workspace_id INTEGER REFERENCES workspaces(id);
ALTER TABLE meeting_summaries ADD COLUMN workspace_id INTEGER REFERENCES workspaces(id);

CREATE INDEX IF NOT EXISTS ix_leads_workspace_id ON leads(workspace_id);
CREATE INDEX IF NOT EXISTS ix_company_analysis_workspace_id ON company_analysis(workspace_id);
CREATE INDEX IF NOT EXISTS ix_outreach_plans_workspace_id ON outreach_plans(workspace_id);
CREATE INDEX IF NOT EXISTS ix_lead_scores_workspace_id ON lead_scores(workspace_id);
CREATE INDEX IF NOT EXISTS ix_crm_sync_logs_workspace_id ON crm_sync_logs(workspace_id);
CREATE INDEX IF NOT EXISTS ix_activity_logs_workspace_id ON activity_logs(workspace_id);
CREATE INDEX IF NOT EXISTS ix_crm_webhook_events_workspace_id ON crm_webhook_events(workspace_id);
CREATE INDEX IF NOT EXISTS ix_hubspot_import_runs_workspace_id ON hubspot_import_runs(workspace_id);
CREATE INDEX IF NOT EXISTS ix_conversations_workspace_id ON conversations(workspace_id);
CREATE INDEX IF NOT EXISTS ix_meeting_summaries_workspace_id ON meeting_summaries(workspace_id);

COMMIT;
