ALTER TABLE detection_alerts ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE detection_alerts ADD COLUMN flagged BOOLEAN NOT NULL DEFAULT FALSE;
CREATE TABLE alert_review_events (
 id UUID PRIMARY KEY, alert_id UUID NOT NULL REFERENCES detection_alerts(id), actor_id UUID NOT NULL REFERENCES auth_accounts(id),
 alert_version BIGINT NOT NULL, flagged BOOLEAN NOT NULL, occurred_at TIMESTAMPTZ NOT NULL,
 UNIQUE(alert_id,alert_version)
);
