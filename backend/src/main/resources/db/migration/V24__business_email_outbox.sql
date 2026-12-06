CREATE TABLE notification_email_deliveries (
 id UUID PRIMARY KEY REFERENCES user_notifications(id), workspace_id UUID NOT NULL REFERENCES workspaces(id), recipient_id UUID NOT NULL REFERENCES auth_accounts(id),
 version BIGINT NOT NULL DEFAULT 0, status VARCHAR(16) NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
 next_attempt_at TIMESTAMPTZ, submitted_at TIMESTAMPTZ, failure_code VARCHAR(40)
);
CREATE INDEX idx_email_delivery_due ON notification_email_deliveries(next_attempt_at) WHERE status IN ('PENDING','RETRY');
