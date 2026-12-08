CREATE TABLE merchant_connections (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces(id),
    label VARCHAR(120) NOT NULL,
    source_url VARCHAR(500) NOT NULL,
    protected_secret TEXT NOT NULL,
    enabled BOOLEAN NOT NULL,
    revision BIGINT NOT NULL DEFAULT 0,
    created_by UUID NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    last_ping_at TIMESTAMPTZ,
    verified_at TIMESTAMPTZ,
    last_received_at TIMESTAMPTZ,
    last_outcome VARCHAR(40),
    UNIQUE(workspace_id, source_url)
);
CREATE INDEX idx_merchant_connections_workspace ON merchant_connections(workspace_id, created_at DESC);
