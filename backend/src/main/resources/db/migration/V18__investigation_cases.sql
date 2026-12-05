CREATE TABLE investigation_cases (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), version BIGINT NOT NULL DEFAULT 0,
    created_by UUID NOT NULL, assigned_to UUID, status VARCHAR(20) NOT NULL CHECK(status IN ('OPEN','INVESTIGATING','PENDING_REVIEW','CLOSED')),
    protected_details TEXT NOT NULL, conclusion VARCHAR(32) CHECK(conclusion IN ('CONFIRMED_FRAUD','ABNORMAL_LEGITIMATE','FALSE_ALERT','INSUFFICIENT_EVIDENCE')),
    created_at TIMESTAMPTZ NOT NULL, updated_at TIMESTAMPTZ NOT NULL,
    CHECK ((status='CLOSED')=(conclusion IS NOT NULL))
);
CREATE INDEX idx_cases_workspace ON investigation_cases(workspace_id,updated_at DESC);
CREATE TABLE investigation_case_alerts (
    id UUID PRIMARY KEY, case_id UUID NOT NULL REFERENCES investigation_cases(id), alert_id UUID NOT NULL UNIQUE REFERENCES detection_alerts(id)
);
CREATE TABLE investigation_reports (
    id UUID PRIMARY KEY, case_id UUID NOT NULL REFERENCES investigation_cases(id), number BIGINT NOT NULL,
    submitted_by UUID NOT NULL, protected_report TEXT NOT NULL, submitted_at TIMESTAMPTZ NOT NULL, UNIQUE(case_id,number)
);
CREATE TABLE investigation_events (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), case_id UUID NOT NULL REFERENCES investigation_cases(id),
    actor_id UUID NOT NULL, action VARCHAR(32) NOT NULL, case_version BIGINT NOT NULL, protected_note TEXT NOT NULL, occurred_at TIMESTAMPTZ NOT NULL
);
