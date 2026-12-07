CREATE UNIQUE INDEX uq_configuration_release_workspace_id ON configuration_releases(workspace_id,id);
CREATE TABLE configuration_applications (
 id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), version BIGINT NOT NULL DEFAULT 0,
 base_release_id UUID NOT NULL, release_id UUID NOT NULL, status VARCHAR(24) NOT NULL,
 confirmation_reference VARCHAR(2000) NOT NULL, submitted_by UUID NOT NULL REFERENCES auth_accounts(id), submitted_at TIMESTAMPTZ NOT NULL,
 reviewed_by UUID REFERENCES auth_accounts(id), reviewed_at TIMESTAMPTZ, applied_by UUID REFERENCES auth_accounts(id), applied_at TIMESTAMPTZ,
 UNIQUE(workspace_id,id), CHECK(base_release_id<>release_id),
 CHECK(status IN ('SUBMITTED','APPROVED','RETURNED','CHANGES_REQUESTED','SUPERSEDED','APPLIED')),
 FOREIGN KEY(workspace_id,base_release_id) REFERENCES configuration_releases(workspace_id,id),
 FOREIGN KEY(workspace_id,release_id) REFERENCES configuration_releases(workspace_id,id)
);
CREATE UNIQUE INDEX uq_pending_configuration_application ON configuration_applications(workspace_id) WHERE status IN ('SUBMITTED','APPROVED');
CREATE INDEX idx_configuration_applications_history ON configuration_applications(workspace_id,submitted_at DESC,id DESC);
CREATE TABLE operating_configurations (
 workspace_id UUID PRIMARY KEY REFERENCES workspaces(id), release_id UUID NOT NULL, application_id UUID NOT NULL,
 applied_at TIMESTAMPTZ NOT NULL,
 FOREIGN KEY(workspace_id,release_id) REFERENCES configuration_releases(workspace_id,id),
 FOREIGN KEY(workspace_id,application_id) REFERENCES configuration_applications(workspace_id,id)
);
CREATE TABLE configuration_application_events (
 id UUID PRIMARY KEY, workspace_id UUID NOT NULL, application_id UUID NOT NULL, actor_id UUID NOT NULL REFERENCES auth_accounts(id),
 action VARCHAR(40) NOT NULL, application_version BIGINT NOT NULL, note VARCHAR(2000), occurred_at TIMESTAMPTZ NOT NULL,
 FOREIGN KEY(workspace_id,application_id) REFERENCES configuration_applications(workspace_id,id)
);
CREATE INDEX idx_configuration_application_events ON configuration_application_events(application_id,application_version,id);
