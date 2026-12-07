ALTER TABLE auth_accounts ADD COLUMN credential_revision BIGINT NOT NULL DEFAULT 0;
ALTER TABLE auth_accounts ADD COLUMN deleted_at TIMESTAMPTZ;
ALTER TABLE auth_accounts ADD CONSTRAINT chk_deleted_account_disabled CHECK(deleted_at IS NULL OR enabled=FALSE);
CREATE TABLE auth_password_resets (
 account_id UUID PRIMARY KEY REFERENCES auth_accounts(id), generation BIGINT NOT NULL DEFAULT 0,
 token_hash VARCHAR(64), expires_at TIMESTAMPTZ, access_revision BIGINT NOT NULL, credential_revision BIGINT NOT NULL,
 last_requested_at TIMESTAMPTZ, window_started_at TIMESTAMPTZ, requests INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX uq_reset_token ON auth_password_resets(token_hash) WHERE token_hash IS NOT NULL;
CREATE TABLE auth_recovery_mail (
 id UUID PRIMARY KEY, account_id UUID NOT NULL REFERENCES auth_accounts(id), kind VARCHAR(24) NOT NULL,
 generation BIGINT NOT NULL, status VARCHAR(16) NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
 next_attempt_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX idx_recovery_mail_due ON auth_recovery_mail(next_attempt_at) WHERE status IN ('PENDING','RETRY');
CREATE TABLE auth_recovery_events (
 id UUID PRIMARY KEY, account_id UUID NOT NULL REFERENCES auth_accounts(id), workspace_id UUID REFERENCES workspaces(id),
 action VARCHAR(32) NOT NULL, occurred_at TIMESTAMPTZ NOT NULL
);
