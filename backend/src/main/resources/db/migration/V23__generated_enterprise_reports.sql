CREATE TABLE generated_reports (
 id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), generated_by UUID NOT NULL REFERENCES auth_accounts(id),
 generated_at TIMESTAMPTZ NOT NULL, period_from TIMESTAMPTZ NOT NULL, period_to TIMESTAMPTZ NOT NULL,
 category VARCHAR(20) NOT NULL, counts TEXT NOT NULL, CHECK(period_from<period_to)
);
CREATE INDEX idx_generated_reports_workspace ON generated_reports(workspace_id,generated_at DESC);
