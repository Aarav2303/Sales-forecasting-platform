-- Add one-time Google email invitation bindings. Apply only after 002 and only
-- to an isolated SQLite copy. It is safe to run once; the helper refuses a rerun.
BEGIN;

CREATE TABLE IF NOT EXISTS google_email_invitation_bindings (
    id INTEGER PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    provider_subject VARCHAR(255) NOT NULL,
    redeemed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_google_email_invitation_binding_email UNIQUE (email)
);

COMMIT;
