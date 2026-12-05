CREATE TABLE workspace_handovers (
    workspace_id UUID PRIMARY KEY REFERENCES workspaces(id),
    version BIGINT NOT NULL DEFAULT 0,
    draft_version BIGINT,
    specification_version BIGINT,
    release_id UUID,
    ready_by UUID,
    ready_at TIMESTAMPTZ,
    approved_by UUID,
    approved_at TIMESTAMPTZ,
    activated_by UUID,
    activated_at TIMESTAMPTZ,
    comment VARCHAR(2000),
    CHECK ((ready_at IS NULL) = (ready_by IS NULL)),
    CHECK ((approved_at IS NULL) = (approved_by IS NULL)),
    CHECK ((activated_at IS NULL) = (activated_by IS NULL)),
    CHECK (approved_at IS NULL OR ready_at IS NOT NULL),
    CHECK (activated_at IS NULL OR approved_at IS NOT NULL)
);
