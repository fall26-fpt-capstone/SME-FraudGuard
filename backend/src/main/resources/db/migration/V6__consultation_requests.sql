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
