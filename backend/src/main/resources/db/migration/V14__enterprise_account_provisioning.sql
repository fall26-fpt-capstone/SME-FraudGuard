ALTER TABLE auth_accounts ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE auth_accounts ADD COLUMN access_revision BIGINT NOT NULL DEFAULT 0;
ALTER TABLE auth_accounts ADD COLUMN contact_email VARCHAR(254);
ALTER TABLE auth_accounts ADD COLUMN setup_pending BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE auth_accounts ADD COLUMN setup_token_hash VARCHAR(64);
ALTER TABLE auth_accounts ADD COLUMN setup_expires_at TIMESTAMPTZ;
ALTER TABLE auth_accounts ADD COLUMN delivery_status VARCHAR(20) NOT NULL DEFAULT 'NOT_REQUIRED'
    CHECK (delivery_status IN ('NOT_REQUIRED','PENDING','SENT'));
CREATE UNIQUE INDEX uq_account_setup_token ON auth_accounts(setup_token_hash) WHERE setup_token_hash IS NOT NULL;
CREATE TABLE auth_account_events (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), account_id UUID NOT NULL REFERENCES auth_accounts(id),
    actor_id UUID NOT NULL, action VARCHAR(32) NOT NULL, confirmation_reference VARCHAR(2000),
    requester VARCHAR(254), role VARCHAR(32) NOT NULL, enabled BOOLEAN NOT NULL, account_version BIGINT NOT NULL, occurred_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE workspace_history DROP CONSTRAINT workspace_history_action_check;
ALTER TABLE workspace_history ADD CONSTRAINT workspace_history_action_check CHECK (action IN (
    'WORKSPACE_CREATED','METADATA_UPDATED','STAFF_ASSIGNED','STAFF_REMOVED','SPECIFICATION_CREATED','SPECIFICATION_UPDATED',
    'HANDOVER_READY','HANDOVER_APPROVED','HANDOVER_RETURNED','HANDOVER_CHANGES_REQUESTED','WORKSPACE_ACTIVATED'));
