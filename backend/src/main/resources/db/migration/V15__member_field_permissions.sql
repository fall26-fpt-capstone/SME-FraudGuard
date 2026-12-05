CREATE TABLE member_field_permissions (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id),
    account_id UUID NOT NULL REFERENCES auth_accounts(id), field_name VARCHAR(64) NOT NULL,
    granted_by UUID NOT NULL, granted_at TIMESTAMPTZ NOT NULL,
    UNIQUE(workspace_id,account_id,field_name)
);
