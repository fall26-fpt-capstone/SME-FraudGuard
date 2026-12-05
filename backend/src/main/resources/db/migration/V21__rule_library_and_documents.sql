CREATE TABLE rule_library_entries (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), rule_code VARCHAR(100) NOT NULL,
    version BIGINT NOT NULL DEFAULT 0, definition TEXT NOT NULL, deleted BOOLEAN NOT NULL DEFAULT FALSE,
    updated_by UUID NOT NULL, updated_at TIMESTAMPTZ NOT NULL, UNIQUE(workspace_id,rule_code)
);
CREATE TABLE onboarding_documents (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), uploaded_by UUID NOT NULL,
    uploaded_at TIMESTAMPTZ NOT NULL, byte_size BIGINT NOT NULL, protected_document TEXT NOT NULL
);
CREATE INDEX idx_documents_workspace ON onboarding_documents(workspace_id,uploaded_at DESC);
