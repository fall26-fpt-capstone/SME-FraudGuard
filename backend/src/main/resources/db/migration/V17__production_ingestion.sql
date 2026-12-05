CREATE TABLE ingestion_keys (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), label VARCHAR(120) NOT NULL,
    key_hash VARCHAR(64) NOT NULL UNIQUE, issued_by UUID NOT NULL, issued_at TIMESTAMPTZ NOT NULL,
    revoked_by UUID, revoked_at TIMESTAMPTZ
);
CREATE INDEX idx_ingestion_keys_workspace ON ingestion_keys(workspace_id,issued_at DESC);
CREATE TABLE ingested_transactions (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), external_id_hash VARCHAR(64) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL, accepted_at TIMESTAMPTZ NOT NULL, channel VARCHAR(8) NOT NULL,
    release_id UUID NOT NULL, protected_values TEXT NOT NULL,
    UNIQUE(workspace_id,external_id_hash)
);
CREATE INDEX idx_transactions_workspace ON ingested_transactions(workspace_id,accepted_at DESC);
CREATE TABLE ingestion_events (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), transaction_id UUID,
    actor_id UUID, action VARCHAR(32) NOT NULL, fields TEXT NOT NULL, occurred_at TIMESTAMPTZ NOT NULL
);
