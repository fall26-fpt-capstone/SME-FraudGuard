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
