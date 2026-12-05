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
