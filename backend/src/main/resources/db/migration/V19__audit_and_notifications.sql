CREATE TABLE audit_events (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), actor_id UUID,
    action VARCHAR(40) NOT NULL, object_id UUID, occurred_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX idx_audit_workspace ON audit_events(workspace_id,occurred_at DESC);
CREATE TABLE user_notifications (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), recipient_id UUID NOT NULL REFERENCES auth_accounts(id),
    kind VARCHAR(40) NOT NULL, reference_id UUID NOT NULL, created_at TIMESTAMPTZ NOT NULL, read_at TIMESTAMPTZ
);
CREATE INDEX idx_notifications_recipient ON user_notifications(recipient_id,created_at DESC);
