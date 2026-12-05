-- Transport-test metadata only. No raw payloads, secrets, customer data or production transactions.
CREATE TABLE sandbox_webhook_receipts (
    id UUID PRIMARY KEY,
    connection_id UUID NOT NULL,
    payload_sha256 VARCHAR(64) NOT NULL,
    source_order_id BIGINT NOT NULL CHECK (source_order_id > 0),
    received_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (connection_id, payload_sha256)
);
