CREATE TABLE configuration_drafts (
    workspace_id UUID PRIMARY KEY REFERENCES workspaces(id),
    version BIGINT NOT NULL DEFAULT 0,
    specification_version BIGINT NOT NULL,
    definition JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

-- Receipts contain counts/version references only, never sample rows or field values.
CREATE TABLE configuration_tests (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces(id),
    receipt JSONB NOT NULL,
    created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX configuration_tests_workspace ON configuration_tests(workspace_id);

CREATE TABLE configuration_releases (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces(id),
    number BIGINT NOT NULL,
    draft_version BIGINT NOT NULL,
    snapshot JSONB NOT NULL,
    readiness_by UUID,
    readiness_at TIMESTAMPTZ,
    confirmation_reference VARCHAR(2000),
    UNIQUE(workspace_id, number),
    UNIQUE(workspace_id, draft_version)
);
CREATE TABLE configuration_events (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces(id),
    actor_id UUID NOT NULL,
    action VARCHAR(40) NOT NULL,
    reference VARCHAR(100) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX configuration_events_workspace_time ON configuration_events(workspace_id, occurred_at DESC);
