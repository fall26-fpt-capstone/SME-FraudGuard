CREATE TABLE ingestion_imports (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), submitted_by UUID NOT NULL,
    release_id UUID NOT NULL, status VARCHAR(16) NOT NULL CHECK(status IN ('PROCESSING','COMPLETED','FAILED')),
    total INTEGER NOT NULL, accepted INTEGER NOT NULL, duplicates INTEGER NOT NULL, errors INTEGER NOT NULL,
    results TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL, completed_at TIMESTAMPTZ
);
CREATE INDEX idx_imports_workspace ON ingestion_imports(workspace_id,created_at DESC);
