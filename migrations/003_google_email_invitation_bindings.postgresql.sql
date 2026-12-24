-- Add one-time Google email invitation bindings. Apply only after 002.
-- This is additive and does not grant access to any existing account.
BEGIN;

CREATE TABLE IF NOT EXISTS google_email_invitation_bindings (
    id SERIAL PRIMARY KEY,
    email VARCHAR(255) NOT NULL,
    provider_subject VARCHAR(255) NOT NULL,
    redeemed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_google_email_invitation_binding_email UNIQUE (email)
);

COMMIT;
