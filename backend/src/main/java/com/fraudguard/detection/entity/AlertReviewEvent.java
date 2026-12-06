package com.fraudguard.detection.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "alert_review_events")
public class AlertReviewEvent {
    @Id private UUID id;
    private UUID alertId;
    private UUID actorId;
    private long alertVersion;
    private boolean flagged;
    private Instant occurredAt;

    protected AlertReviewEvent() {}

    public AlertReviewEvent(UUID alert, UUID actor, long version, boolean flagged, Instant now) {
        id = UUID.randomUUID();
        alertId = alert;
        actorId = actor;
        alertVersion = version;
        this.flagged = flagged;
        occurredAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getActorId() {
        return actorId;
    }

    public long getAlertVersion() {
        return alertVersion;
    }

    public boolean isFlagged() {
        return flagged;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }
}
