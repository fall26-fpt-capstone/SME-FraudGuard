-- Generated 2026-12-09 by generate_inventory.py. Source migration chain, not a live pg_dump.
-- Reference material only: use Flyway to apply versioned migrations; do not run this concatenation manually.

-- SOURCE: backend/src/main/resources/db/migration/V1__init.sql SHA-256 376881d13df729f5c8e5de6a30f805bc5607f7160b7103f84548462ddff5441c
-- Single-schema multi-tenancy: every business table carries tenant_id.
-- No foreign keys across module boundaries (ingestion / ruleengine / dashboard):
-- cases.transaction_id is a plain reference to the external transaction id.

CREATE TABLE transactions (
    id              UUID         PRIMARY KEY,
    tenant_id       VARCHAR(64)  NOT NULL,
    transaction_id  VARCHAR(128) NOT NULL,
    occurred_at     TIMESTAMPTZ  NOT NULL,
    source_channel  VARCHAR(32)  NOT NULL,
    semantic_fields JSONB        NOT NULL DEFAULT '{}'::jsonb,
    created_at      TIMESTAMPTZ  NOT NULL,
    updated_at      TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uq_transactions_tenant_txn UNIQUE (tenant_id, transaction_id)
);
CREATE INDEX idx_transactions_tenant_occurred ON transactions (tenant_id, occurred_at DESC);

CREATE TABLE rules (
    id              UUID         PRIMARY KEY,
    tenant_id       VARCHAR(64)  NOT NULL,
    name            VARCHAR(255) NOT NULL,
    description     TEXT,
    status          VARCHAR(32)  NOT NULL,
    current_version INTEGER      NOT NULL DEFAULT 0,
    created_at      TIMESTAMPTZ  NOT NULL,
    updated_at      TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uq_rules_tenant_name UNIQUE (tenant_id, name)
);
CREATE INDEX idx_rules_tenant_status ON rules (tenant_id, status);

CREATE TABLE rule_versions (
    id             UUID         PRIMARY KEY,
    tenant_id      VARCHAR(64)  NOT NULL,
    rule_id        UUID         NOT NULL REFERENCES rules (id),
    version_number INTEGER      NOT NULL,
    definition     JSONB        NOT NULL DEFAULT '{}'::jsonb,
    published      BOOLEAN      NOT NULL DEFAULT FALSE,
    created_by     VARCHAR(128),
    created_at     TIMESTAMPTZ  NOT NULL,
    updated_at     TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uq_rule_versions_rule_version UNIQUE (rule_id, version_number)
);
CREATE INDEX idx_rule_versions_tenant ON rule_versions (tenant_id);

CREATE TABLE cases (
    id             UUID             PRIMARY KEY,
    tenant_id      VARCHAR(64)      NOT NULL,
    transaction_id VARCHAR(128)     NOT NULL,
    status         VARCHAR(32)      NOT NULL,
    severity       VARCHAR(16)      NOT NULL,
    score          DOUBLE PRECISION NOT NULL,
    assignee       VARCHAR(128),
    opened_at      TIMESTAMPTZ      NOT NULL,
    resolved_at    TIMESTAMPTZ,
    created_at     TIMESTAMPTZ      NOT NULL,
    updated_at     TIMESTAMPTZ      NOT NULL
);
CREATE INDEX idx_cases_tenant_status_opened ON cases (tenant_id, status, opened_at DESC);
CREATE INDEX idx_cases_tenant_transaction ON cases (tenant_id, transaction_id);


-- SOURCE: backend/src/main/resources/db/migration/V2__auth_accounts_and_sessions.sql SHA-256 d2614a645217ea45f0ab4fda635f117d61b1c5bd287fc2c428f72892e8d70a31
CREATE TABLE auth_accounts (
    id UUID PRIMARY KEY,
    login_name VARCHAR(128) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(32) NOT NULL CHECK (role IN (
        'PLATFORM_ADMIN', 'IMPLEMENTATION_STAFF', 'SME_ADMIN', 'OPERATOR', 'INVESTIGATOR')),
    workspace_id VARCHAR(64),
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
    CONSTRAINT ck_auth_account_scope CHECK (
        (role IN ('PLATFORM_ADMIN', 'IMPLEMENTATION_STAFF') AND workspace_id IS NULL) OR
        (role IN ('SME_ADMIN', 'OPERATOR', 'INVESTIGATOR') AND workspace_id IS NOT NULL
            AND length(trim(workspace_id)) > 0))
);

CREATE TABLE auth_sessions (
    id UUID PRIMARY KEY,
    account_id UUID NOT NULL REFERENCES auth_accounts(id),
    workspace_id VARCHAR(64),
    platform_scope BOOLEAN NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE INDEX idx_auth_sessions_account ON auth_sessions(account_id);


-- SOURCE: backend/src/main/resources/db/migration/V3__plan_offer_catalogue.sql SHA-256 34243a440fe4825473b8a38e848b6b154ab1dee763fa14c1a6ddc5664a54585c
CREATE TABLE subscription_plan_offers (
    id UUID PRIMARY KEY,
    name VARCHAR(120) NOT NULL CHECK (length(trim(name)) > 0),
    description VARCHAR(2000) NOT NULL CHECK (length(trim(description)) > 0),
    plan_type VARCHAR(20) NOT NULL CHECK (plan_type IN ('FREE', 'SUBSCRIPTION')),
    monthly_price NUMERIC(19,4) NOT NULL CHECK (monthly_price >= 0),
    annual_price NUMERIC(19,4) NOT NULL CHECK (annual_price >= 0),
    currency VARCHAR(3) NOT NULL CHECK (currency ~ '^[A-Z]{3}$'),
    tax_treatment VARCHAR(500) NOT NULL CHECK (length(trim(tax_treatment)) > 0),
    available BOOLEAN NOT NULL,
    version BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT ck_free_offer_prices CHECK (plan_type <> 'FREE' OR (monthly_price = 0 AND annual_price = 0))
);

CREATE TABLE subscription_plan_offer_history (
    id UUID PRIMARY KEY,
    offer_id UUID NOT NULL REFERENCES subscription_plan_offers(id),
    actor_id UUID NOT NULL,
    action VARCHAR(16) NOT NULL CHECK (action IN ('CREATED', 'UPDATED', 'RETIRED')),
    version BIGINT NOT NULL,
    name VARCHAR(120) NOT NULL,
    description VARCHAR(2000) NOT NULL,
    plan_type VARCHAR(20) NOT NULL,
    monthly_price NUMERIC(19,4) NOT NULL,
    annual_price NUMERIC(19,4) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    tax_treatment VARCHAR(500) NOT NULL,
    available BOOLEAN NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL,
    UNIQUE (offer_id, version)
);


-- SOURCE: backend/src/main/resources/db/migration/V4__workspace_metadata_and_assignments.sql SHA-256 286fe0ec7b47ed17c27e48a8511180a8f9e5b79ff50ec68404c14397dd0a47e8
CREATE TABLE workspaces (
    id UUID PRIMARY KEY,
    workspace_key VARCHAR(64) NOT NULL UNIQUE CHECK (workspace_key ~ '^[a-z0-9][a-z0-9-]{0,63}$'),
    enterprise_name VARCHAR(255) NOT NULL CHECK (length(trim(enterprise_name)) > 0),
    contact_name VARCHAR(120) NOT NULL CHECK (length(trim(contact_name)) > 0),
    contact_email VARCHAR(254) NOT NULL,
    contact_phone VARCHAR(40),
    version BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);
CREATE UNIQUE INDEX uq_workspaces_enterprise_name ON workspaces(lower(enterprise_name));

CREATE TABLE workspace_staff_assignments (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces(id),
    staff_id UUID NOT NULL,
    active BOOLEAN NOT NULL,
    assigned_at TIMESTAMPTZ NOT NULL,
    UNIQUE(workspace_id, staff_id)
);
CREATE INDEX idx_workspace_staff_active ON workspace_staff_assignments(staff_id, active, workspace_id);

CREATE TABLE workspace_specifications (
    workspace_id UUID PRIMARY KEY REFERENCES workspaces(id),
    business_specification VARCHAR(10000) NOT NULL CHECK (length(trim(business_specification)) > 0),
    field_descriptions VARCHAR(10000),
    known_anomaly_conditions VARCHAR(10000),
    version BIGINT NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE workspace_history (
    id UUID PRIMARY KEY,
    workspace_id UUID NOT NULL REFERENCES workspaces(id),
    actor_id UUID NOT NULL,
    action VARCHAR(32) NOT NULL CHECK (action IN ('METADATA_UPDATED', 'STAFF_ASSIGNED', 'STAFF_REMOVED',
        'SPECIFICATION_CREATED', 'SPECIFICATION_UPDATED')),
    workspace_version BIGINT NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL,
    details TEXT NOT NULL
);
CREATE INDEX idx_workspace_history ON workspace_history(workspace_id, occurred_at DESC, id DESC);


-- SOURCE: backend/src/main/resources/db/migration/V5__auth_workspace_uuid.sql SHA-256 fa89650ae291b1c8e9684f3125f244152d3ffb3d9af8db0e7837b779d336d8c4
-- Resolve legacy account keys before changing their meaning. Do not fabricate workspaces.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM auth_accounts a
        LEFT JOIN workspaces w ON w.workspace_key = a.workspace_id
        WHERE a.workspace_id IS NOT NULL AND w.id IS NULL
    ) THEN
        RAISE EXCEPTION 'Cannot migrate auth workspace scope: account workspace keys have no matching workspace. Reconcile verified workspace records before retrying V5.';
    END IF;
END $$;

ALTER TABLE auth_accounts RENAME COLUMN workspace_id TO workspace_key;
ALTER TABLE auth_accounts ADD COLUMN workspace_id UUID;
UPDATE auth_accounts a SET workspace_id = w.id
FROM workspaces w WHERE w.workspace_key = a.workspace_key;

-- Both values are immutable workspace identity; prevent mismatched UUID/key pairs.
ALTER TABLE workspaces ADD CONSTRAINT uq_workspace_id_key UNIQUE (id, workspace_key);
ALTER TABLE auth_accounts DROP CONSTRAINT ck_auth_account_scope;
ALTER TABLE auth_accounts ADD CONSTRAINT ck_auth_account_scope CHECK (
    (role IN ('PLATFORM_ADMIN', 'IMPLEMENTATION_STAFF') AND workspace_id IS NULL AND workspace_key IS NULL) OR
    (role IN ('SME_ADMIN', 'OPERATOR', 'INVESTIGATOR') AND workspace_id IS NOT NULL AND workspace_key IS NOT NULL)
);
ALTER TABLE auth_accounts ADD CONSTRAINT fk_auth_account_workspace
    FOREIGN KEY (workspace_id, workspace_key) REFERENCES workspaces(id, workspace_key);

ALTER TABLE auth_sessions RENAME COLUMN workspace_id TO workspace_key;
ALTER TABLE auth_sessions ADD COLUMN workspace_id UUID;
UPDATE auth_sessions s SET workspace_id = w.id
FROM workspaces w WHERE w.workspace_key = s.workspace_key;

-- Retain historical sessions, but require enterprise users to log in under the new contract.
-- This also closes stale sessions whose old scope no longer maps to a workspace.
UPDATE auth_sessions SET revoked = TRUE WHERE NOT platform_scope;
ALTER TABLE auth_sessions ADD CONSTRAINT fk_auth_session_workspace
    FOREIGN KEY (workspace_id, workspace_key) REFERENCES workspaces(id, workspace_key);


-- SOURCE: backend/src/main/resources/db/migration/V6__consultation_requests.sql SHA-256 f5b161ebb3f4175dab0978443f573200627e256cad5e2f47ce3eb9eead98e9cd
CREATE TABLE consultation_requests (
    id UUID PRIMARY KEY,
    enterprise_name VARCHAR(255) NOT NULL CHECK (length(trim(enterprise_name)) > 0),
    contact_name VARCHAR(120) NOT NULL CHECK (length(trim(contact_name)) > 0),
    contact_email VARCHAR(254),
    contact_phone VARCHAR(40),
    website VARCHAR(255),
    message VARCHAR(2000) NOT NULL CHECK (length(trim(message)) > 0),
    status VARCHAR(16) NOT NULL CHECK (status IN ('PENDING', 'CONSULTED')),
    version BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL,
    consulted_at TIMESTAMPTZ,
    consulted_by UUID,
    CHECK (nullif(trim(contact_email), '') IS NOT NULL OR nullif(trim(contact_phone), '') IS NOT NULL),
    CHECK ((status = 'PENDING' AND consulted_at IS NULL AND consulted_by IS NULL)
        OR (status = 'CONSULTED' AND consulted_at IS NOT NULL AND consulted_by IS NOT NULL))
);
CREATE INDEX idx_consultation_created ON consultation_requests(created_at DESC, id DESC);
CREATE INDEX idx_consultation_status_created ON consultation_requests(status, created_at DESC, id DESC);


-- SOURCE: backend/src/main/resources/db/migration/V7__account_and_workspace_actor_names.sql SHA-256 10cf69c692521f8579d8e3a00670df67ff14a6237dc2e1518437640ada7a5065
ALTER TABLE auth_accounts
    ADD COLUMN display_name VARCHAR(120)
    CHECK (display_name IS NULL OR length(trim(display_name)) > 0);

ALTER TABLE workspace_history ADD COLUMN actor_name VARCHAR(128);

-- Old events have no name snapshot; retain the known login at migration time.
UPDATE workspace_history h
SET actor_name = a.login_name
FROM auth_accounts a
WHERE h.actor_id = a.id;


-- SOURCE: backend/src/main/resources/db/migration/V8__rule_configuration_testing.sql SHA-256 3284c7543105b031e564c98b9923efe83be9109883b5b91be066de06bf9f604d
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


-- SOURCE: backend/src/main/resources/db/migration/V9__sandbox_webhook_receipts.sql SHA-256 65ae3574722cdf6e37472d9146ea690e67ca6ee2c6bcc5f89538a4ac7f8e5267
-- Transport-test metadata only. No raw payloads, secrets, customer data or production transactions.
CREATE TABLE sandbox_webhook_receipts (
    id UUID PRIMARY KEY,
    connection_id UUID NOT NULL,
    payload_sha256 VARCHAR(64) NOT NULL,
    source_order_id BIGINT NOT NULL CHECK (source_order_id > 0),
    received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (connection_id, payload_sha256)
);


-- SOURCE: backend/src/main/resources/db/migration/V10__workspace_handover.sql SHA-256 31ce500312cb07213e373a443b4a9efd718ca100327283147b70671a86a3149a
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


-- SOURCE: backend/src/main/resources/db/migration/V11__subscription_lifecycle.sql SHA-256 9b2954f0570785c1eb80777b73af06b0597463d360598ca73349c8d78d2acbea
CREATE TABLE workspace_plan_allocations (
    workspace_id UUID PRIMARY KEY REFERENCES workspaces(id), version BIGINT NOT NULL DEFAULT 0,
    offer_id UUID NOT NULL REFERENCES subscription_plan_offers(id), offer_name VARCHAR(120) NOT NULL,
    plan_type VARCHAR(20) NOT NULL CHECK (plan_type IN ('FREE','SUBSCRIPTION')),
    period VARCHAR(8) CHECK (period IN ('MONTH','YEAR')), allocated_by UUID NOT NULL, allocated_at TIMESTAMPTZ NOT NULL,
    CHECK ((plan_type='FREE' AND period IS NULL) OR (plan_type='SUBSCRIPTION' AND period IS NOT NULL))
);
CREATE TABLE subscription_purchases (
    id UUID PRIMARY KEY, reference VARCHAR(32) NOT NULL UNIQUE,
    workspace_id UUID NOT NULL REFERENCES workspaces(id), requested_by UUID NOT NULL, request_id UUID NOT NULL,
    offer_id UUID NOT NULL REFERENCES subscription_plan_offers(id), offer_name VARCHAR(120) NOT NULL,
    offer_version BIGINT NOT NULL, period VARCHAR(8) NOT NULL CHECK (period IN ('MONTH','YEAR')),
    amount NUMERIC(19,4) NOT NULL CHECK (amount>0), currency VARCHAR(3) NOT NULL CHECK(currency='VND'),
    tax_treatment VARCHAR(500) NOT NULL, merchant_code VARCHAR(8) NOT NULL,
    status VARCHAR(16) NOT NULL CHECK (status IN ('PENDING','PAID','FAILED','CANCELLED')),
    created_at TIMESTAMPTZ NOT NULL, checkout_expires_at TIMESTAMPTZ NOT NULL, checkout_url TEXT NOT NULL,
    provider_transaction_no VARCHAR(15), response_code VARCHAR(2), transaction_status VARCHAR(2), paid_at TIMESTAMPTZ,
    applied_from TIMESTAMPTZ, applied_until TIMESTAMPTZ,
    UNIQUE (workspace_id,request_id), UNIQUE (merchant_code,provider_transaction_no),
    CHECK (checkout_expires_at>created_at),
    CHECK (status<>'PAID' OR (provider_transaction_no IS NOT NULL AND paid_at IS NOT NULL AND applied_from IS NOT NULL AND applied_until>applied_from))
);
CREATE INDEX subscription_purchases_workspace ON subscription_purchases(workspace_id,created_at);
CREATE TABLE subscription_terms (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id),
    offer_id UUID NOT NULL REFERENCES subscription_plan_offers(id), offer_name VARCHAR(120) NOT NULL,
    source VARCHAR(16) NOT NULL CHECK(source IN ('INITIAL','VNPAY')), source_id UUID NOT NULL UNIQUE,
    starts_at TIMESTAMPTZ NOT NULL, expires_at TIMESTAMPTZ NOT NULL CHECK(expires_at>starts_at)
);
CREATE INDEX subscription_terms_workspace ON subscription_terms(workspace_id,expires_at);
CREATE TABLE subscription_events (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), actor_id UUID,
    action VARCHAR(40) NOT NULL, reference UUID NOT NULL, occurred_at TIMESTAMPTZ NOT NULL, details TEXT NOT NULL
);
CREATE INDEX subscription_events_workspace ON subscription_events(workspace_id,occurred_at);


-- SOURCE: backend/src/main/resources/db/migration/V12__handover_history_actions.sql SHA-256 f4e878ca3fe52c7515f9de3693faa0b5d05369961a6f2765bb1d6c395a3a5506
ALTER TABLE workspace_history DROP CONSTRAINT workspace_history_action_check;
ALTER TABLE workspace_history ADD CONSTRAINT workspace_history_action_check CHECK (action IN (
    'METADATA_UPDATED', 'STAFF_ASSIGNED', 'STAFF_REMOVED', 'SPECIFICATION_CREATED', 'SPECIFICATION_UPDATED',
    'HANDOVER_READY', 'HANDOVER_APPROVED', 'HANDOVER_RETURNED', 'HANDOVER_CHANGES_REQUESTED', 'WORKSPACE_ACTIVATED'
));


-- SOURCE: backend/src/main/resources/db/migration/V13__unused_plan_deletion.sql SHA-256 a93f7b0b80d7b87c0ea47063ebd0481b50c8f079bfd98f01add80d2b7d8bb7df
ALTER TABLE subscription_plan_offers ADD COLUMN deleted BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE subscription_plan_offers ADD CONSTRAINT ck_deleted_offer_unavailable CHECK (NOT deleted OR NOT available);
ALTER TABLE subscription_plan_offer_history DROP CONSTRAINT subscription_plan_offer_history_action_check;
ALTER TABLE subscription_plan_offer_history ADD CONSTRAINT subscription_plan_offer_history_action_check
    CHECK (action IN ('CREATED','UPDATED','RETIRED','DELETED'));


-- SOURCE: backend/src/main/resources/db/migration/V14__enterprise_account_provisioning.sql SHA-256 ba869633849142c083e522ab34bc69c691fa89d6357389609bc3a1f3a0212887
ALTER TABLE auth_accounts ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE auth_accounts ADD COLUMN access_revision BIGINT NOT NULL DEFAULT 0;
ALTER TABLE auth_accounts ADD COLUMN contact_email VARCHAR(254);
ALTER TABLE auth_accounts ADD COLUMN setup_pending BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE auth_accounts ADD COLUMN setup_token_hash VARCHAR(64);
ALTER TABLE auth_accounts ADD COLUMN setup_expires_at TIMESTAMPTZ;
ALTER TABLE auth_accounts ADD COLUMN delivery_status VARCHAR(20) NOT NULL DEFAULT 'NOT_REQUIRED'
    CHECK (delivery_status IN ('NOT_REQUIRED','PENDING','SENT'));
CREATE UNIQUE INDEX uq_account_setup_token ON auth_accounts(setup_token_hash) WHERE setup_token_hash IS NOT NULL;
CREATE TABLE auth_account_events (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), account_id UUID NOT NULL REFERENCES auth_accounts(id),
    actor_id UUID NOT NULL, action VARCHAR(32) NOT NULL, confirmation_reference VARCHAR(2000),
    requester VARCHAR(254), role VARCHAR(32) NOT NULL, enabled BOOLEAN NOT NULL, account_version BIGINT NOT NULL, occurred_at TIMESTAMPTZ NOT NULL
);
ALTER TABLE workspace_history DROP CONSTRAINT workspace_history_action_check;
ALTER TABLE workspace_history ADD CONSTRAINT workspace_history_action_check CHECK (action IN (
    'WORKSPACE_CREATED','METADATA_UPDATED','STAFF_ASSIGNED','STAFF_REMOVED','SPECIFICATION_CREATED','SPECIFICATION_UPDATED',
    'HANDOVER_READY','HANDOVER_APPROVED','HANDOVER_RETURNED','HANDOVER_CHANGES_REQUESTED','WORKSPACE_ACTIVATED'));


-- SOURCE: backend/src/main/resources/db/migration/V15__member_field_permissions.sql SHA-256 e02bc0812a4cc4b65c64f7f2c13924b617bc7e6bfa577b6a9017ac73b5385652
CREATE TABLE member_field_permissions (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id),
    account_id UUID NOT NULL REFERENCES auth_accounts(id), field_name VARCHAR(64) NOT NULL,
    granted_by UUID NOT NULL, granted_at TIMESTAMPTZ NOT NULL,
    UNIQUE(workspace_id,account_id,field_name)
);


-- SOURCE: backend/src/main/resources/db/migration/V16__detection_attempts_alerts.sql SHA-256 218c2657aca105e68efd27385ac73d2e08605632c335c40c0c7c753b475a1902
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


-- SOURCE: backend/src/main/resources/db/migration/V17__production_ingestion.sql SHA-256 cbae81220671d43bc5ab81da4e9ea67c9289c808d2df4c3f32fe05b9f20441d9
CREATE TABLE ingestion_keys (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), label VARCHAR(120) NOT NULL,
    key_hash VARCHAR(64) NOT NULL UNIQUE, issued_by UUID NOT NULL, issued_at TIMESTAMPTZ NOT NULL,
    revoked_by UUID, revoked_at TIMESTAMPTZ
);
CREATE INDEX idx_ingestion_keys_workspace ON ingestion_keys(workspace_id,issued_at DESC);
CREATE TABLE ingested_transactions (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), external_id_hash VARCHAR(64) NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL, accepted_at TIMESTAMPTZ NOT NULL, channel VARCHAR(8) NOT NULL,
    release_id UUID NOT NULL, protected_values TEXT NOT NULL,
    UNIQUE(workspace_id,external_id_hash)
);
CREATE INDEX idx_transactions_workspace ON ingested_transactions(workspace_id,accepted_at DESC);
CREATE TABLE ingestion_events (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), transaction_id UUID,
    actor_id UUID, action VARCHAR(32) NOT NULL, fields TEXT NOT NULL, occurred_at TIMESTAMPTZ NOT NULL
);


-- SOURCE: backend/src/main/resources/db/migration/V18__investigation_cases.sql SHA-256 3ed4a1004e912f8ccfc0c500cbdf5e946ba44a2a9cf6f88a2978864f77e28e5d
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


-- SOURCE: backend/src/main/resources/db/migration/V19__audit_and_notifications.sql SHA-256 0b21a69365e9807f25facf10e8f035b96334159632eebbeaddb697e699761441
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


-- SOURCE: backend/src/main/resources/db/migration/V20__import_progress.sql SHA-256 0a036708caf1ebc6c4ced2db18d394d43cf978f01984e29c1e80dfcd45ad509d
CREATE TABLE ingestion_imports (
    id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), submitted_by UUID NOT NULL,
    release_id UUID NOT NULL, status VARCHAR(16) NOT NULL CHECK(status IN ('PROCESSING','COMPLETED','FAILED')),
    total INTEGER NOT NULL, accepted INTEGER NOT NULL, duplicates INTEGER NOT NULL, errors INTEGER NOT NULL,
    results TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL, completed_at TIMESTAMPTZ
);
CREATE INDEX idx_imports_workspace ON ingestion_imports(workspace_id,created_at DESC);


-- SOURCE: backend/src/main/resources/db/migration/V21__rule_library_and_documents.sql SHA-256 7dc1eac82438bcdeacb1134eeb8cc156dd589bdd9a51af332d54288291f1e99e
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


-- SOURCE: backend/src/main/resources/db/migration/V22__alert_review_history.sql SHA-256 b7984b1b95e62761607d87b3560cc159cd85f3b36c0306244488e1143ea3de92
ALTER TABLE detection_alerts ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE detection_alerts ADD COLUMN flagged BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE alert_review_events (
 id UUID PRIMARY KEY, alert_id UUID NOT NULL REFERENCES detection_alerts(id), actor_id UUID NOT NULL REFERENCES auth_accounts(id),
 alert_version BIGINT NOT NULL, flagged BOOLEAN NOT NULL, occurred_at TIMESTAMPTZ NOT NULL,
 UNIQUE(alert_id,alert_version)
);


-- SOURCE: backend/src/main/resources/db/migration/V23__generated_enterprise_reports.sql SHA-256 669ab80af51ac5fd6d6fd0d55af0acbc944e110c469328392840bb85fe843238
CREATE TABLE generated_reports (
 id UUID PRIMARY KEY, workspace_id UUID NOT NULL REFERENCES workspaces(id), generated_by UUID NOT NULL REFERENCES auth_accounts(id),
 generated_at TIMESTAMPTZ NOT NULL, period_from TIMESTAMPTZ NOT NULL, period_to TIMESTAMPTZ NOT NULL,
 category VARCHAR(20) NOT NULL, counts TEXT NOT NULL, CHECK(period_from<period_to)
);
CREATE INDEX idx_generated_reports_workspace ON generated_reports(workspace_id,generated_at DESC);


-- SOURCE: backend/src/main/resources/db/migration/V24__business_email_outbox.sql SHA-256 c387d0685ad32b43af9b2c02ca18ac9e47ef22f8cefc5922784aff900ad3755e
CREATE TABLE notification_email_deliveries (
 id UUID PRIMARY KEY REFERENCES user_notifications(id), workspace_id UUID NOT NULL REFERENCES workspaces(id), recipient_id UUID NOT NULL REFERENCES auth_accounts(id),
 version BIGINT NOT NULL DEFAULT 0, status VARCHAR(16) NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
 next_attempt_at TIMESTAMPTZ, submitted_at TIMESTAMPTZ, failure_code VARCHAR(40)
);
CREATE INDEX idx_email_delivery_due ON notification_email_deliveries(next_attempt_at) WHERE status IN ('PENDING','RETRY');


-- SOURCE: backend/src/main/resources/db/migration/V25__ai_connection_control.sql SHA-256 25b72be94f05ff87453cbfd5a598c2601052a097435cb3e2aec2260ca9fa36cf
CREATE TABLE ai_connection_settings (
    id UUID PRIMARY KEY,
    enabled BOOLEAN NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    updated_at TIMESTAMPTZ,
    updated_by UUID REFERENCES auth_accounts(id),
    CONSTRAINT ai_connection_singleton CHECK (id = '00000000-0000-0000-0000-000000000001')
);
INSERT INTO ai_connection_settings (id, enabled) VALUES ('00000000-0000-0000-0000-000000000001', true);

CREATE TABLE ai_connection_events (
    id UUID PRIMARY KEY,
    actor_id UUID NOT NULL REFERENCES auth_accounts(id),
    action VARCHAR(40) NOT NULL,
    setting_version BIGINT NOT NULL,
    occurred_at TIMESTAMPTZ NOT NULL
);


-- SOURCE: backend/src/main/resources/db/migration/V26__account_recovery_lifecycle.sql SHA-256 3c95d0438210dbff8b13a5251e17f0ffb07bab46953a80423d6327d747768fc7
ALTER TABLE auth_accounts ADD COLUMN credential_revision BIGINT NOT NULL DEFAULT 0;
ALTER TABLE auth_accounts ADD COLUMN deleted_at TIMESTAMPTZ;
ALTER TABLE auth_accounts ADD CONSTRAINT chk_deleted_account_disabled CHECK(deleted_at IS NULL OR enabled=FALSE);
CREATE TABLE auth_password_resets (
 account_id UUID PRIMARY KEY REFERENCES auth_accounts(id), generation BIGINT NOT NULL DEFAULT 0,
 token_hash VARCHAR(64), expires_at TIMESTAMPTZ, access_revision BIGINT NOT NULL, credential_revision BIGINT NOT NULL,
 last_requested_at TIMESTAMPTZ, window_started_at TIMESTAMPTZ, requests INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX uq_reset_token ON auth_password_resets(token_hash) WHERE token_hash IS NOT NULL;
CREATE TABLE auth_recovery_mail (
 id UUID PRIMARY KEY, account_id UUID NOT NULL REFERENCES auth_accounts(id), kind VARCHAR(24) NOT NULL,
 generation BIGINT NOT NULL, status VARCHAR(16) NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
 next_attempt_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX idx_recovery_mail_due ON auth_recovery_mail(next_attempt_at) WHERE status IN ('PENDING','RETRY');
CREATE TABLE auth_recovery_events (
 id UUID PRIMARY KEY, account_id UUID NOT NULL REFERENCES auth_accounts(id), workspace_id UUID REFERENCES workspaces(id),
 action VARCHAR(32) NOT NULL, occurred_at TIMESTAMPTZ NOT NULL
);


-- SOURCE: backend/src/main/resources/db/migration/V27__post_activation_configuration.sql SHA-256 e474dbadccb7b89c3858c744d34e5153d887248f526f8936a6c5eb81b6ce4040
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


-- SOURCE: backend/src/main/resources/db/migration/V28__initial_plan_price_snapshot.sql SHA-256 79790d1edb70b72293e95f931dd267e5129d269c3cb54b94f92f6d14ddfee9d1
-- Historical allocations have no reliable price snapshot. Do not invent past revenue.
ALTER TABLE workspace_plan_allocations
    ADD COLUMN offer_version BIGINT,
    ADD COLUMN amount NUMERIC(19,4),
    ADD COLUMN currency VARCHAR(3),
    ADD COLUMN tax_treatment VARCHAR(500),
    ADD CONSTRAINT allocation_price_snapshot CHECK (
        (offer_version IS NULL AND amount IS NULL AND currency IS NULL AND tax_treatment IS NULL)
        OR (offer_version IS NOT NULL AND offer_version >= 0 AND amount IS NOT NULL AND amount >= 0
            AND currency IS NOT NULL AND currency ~ '^[A-Z]{3}$' AND tax_treatment IS NOT NULL)
    );


-- SOURCE: backend/src/main/resources/db/migration/V29__platform_revenue_index.sql SHA-256 b81cfa83935b54af9a22d30130b85c91a08f41c13de1bcfdb6388fa47bb7bcb0
-- Platform reporting filters by recognition time without an enterprise predicate.
CREATE INDEX subscription_events_revenue_time ON subscription_events(occurred_at)
    WHERE action = 'REVENUE_RECOGNIZED';
