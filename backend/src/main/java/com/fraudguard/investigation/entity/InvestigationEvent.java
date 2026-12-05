package com.fraudguard.investigation.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "investigation_events")
public class InvestigationEvent {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID caseId;
    private UUID actorId;

    @Column(length = 32)
    private String action;

    private long caseVersion;

    @Column(columnDefinition = "text")
    private String protectedNote;

    private Instant occurredAt;

    protected InvestigationEvent() {}

    public InvestigationEvent(
            UUID workspace,
            UUID caseId,
            UUID actor,
            String action,
            long version,
            String note,
            Instant now) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        this.caseId = caseId;
        actorId = actor;
        this.action = action;
        caseVersion = version;
        protectedNote = note;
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

    public long getCaseVersion() {
        return caseVersion;
    }

    public String getProtectedNote() {
        return protectedNote;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }
}
