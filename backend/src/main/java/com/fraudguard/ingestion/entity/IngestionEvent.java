package com.fraudguard.ingestion.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "ingestion_events")
public class IngestionEvent {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID transactionId;
    private UUID actorId;

    @Column(length = 32)
    private String action;

    @Column(columnDefinition = "text")
    private String fields;

    private Instant occurredAt;

    protected IngestionEvent() {}

    public IngestionEvent(
            UUID workspace,
            UUID transaction,
            UUID actor,
            String action,
            String fields,
            Instant now) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        transactionId = transaction;
        actorId = actor;
        this.action = action;
        this.fields = fields;
        occurredAt = now;
    }
}
