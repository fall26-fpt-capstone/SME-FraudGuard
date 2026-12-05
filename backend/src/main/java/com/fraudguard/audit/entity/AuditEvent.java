package com.fraudguard.audit.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "audit_events")
public class AuditEvent {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID actorId;

    @Column(length = 40)
    private String action;

    private UUID objectId;
    private Instant occurredAt;

    protected AuditEvent() {}

    public AuditEvent(UUID workspace, UUID actor, String action, UUID objectId, Instant now) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        actorId = actor;
        this.action = action;
        this.objectId = objectId;
        occurredAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getActorId() {
        return actorId;
    }

    public String getAction() {
        return action;
    }

    public UUID getObjectId() {
        return objectId;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }
}
