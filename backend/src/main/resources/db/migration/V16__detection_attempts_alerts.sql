CREATE TABLE detection_attempts (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), transaction_id UUID NOT NULL,
    release_id UUID NOT NULL, transaction_time TIMESTAMPTZ NOT NULL, source VARCHAR(20) NOT NULL,
    outcome VARCHAR(10) NOT NULL CHECK(outcome IN ('NORMAL','ABNORMAL')), evaluator_version VARCHAR(100) NOT NULL,
    model_version VARCHAR(100), evidence TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL,
    UNIQUE(transaction_id,source)
);
CREATE INDEX idx_attempts_workspace ON detection_attempts(workspace_id,created_at DESC);
CREATE TABLE detection_alerts (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), transaction_id UUID NOT NULL,
    attempt_id UUID NOT NULL UNIQUE REFERENCES detection_attempts(id), source VARCHAR(10) NOT NULL CHECK(source IN ('RULE','AI')),
    evidence TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL,
    UNIQUE(transaction_id,source)
);
CREATE INDEX idx_alerts_workspace ON detection_alerts(workspace_id,created_at DESC);
