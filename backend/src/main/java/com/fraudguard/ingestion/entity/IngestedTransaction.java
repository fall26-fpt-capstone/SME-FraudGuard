package com.fraudguard.ingestion.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "ingested_transactions")
public class IngestedTransaction {
    @Id private UUID id;
    private UUID workspaceId;

    @Column(length = 64)
    private String externalIdHash;

    private Instant occurredAt;
    private Instant acceptedAt;

    @Column(length = 8)
    private String channel;

    private UUID releaseId;

    @Column(columnDefinition = "text")
    private String protectedValues;

    protected IngestedTransaction() {}

    public IngestedTransaction(
            UUID id,
            UUID workspace,
            String externalHash,
            Instant occurred,
            String channel,
            UUID release,
            String values,
            Instant now) {
        this.id = id;
        workspaceId = workspace;
        externalIdHash = externalHash;
        occurredAt = occurred;
        this.channel = channel;
        releaseId = release;
        protectedValues = values;
        acceptedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getWorkspaceId() {
        return workspaceId;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }

    public Instant getAcceptedAt() {
        return acceptedAt;
    }

    public String getChannel() {
        return channel;
    }

    public UUID getReleaseId() {
        return releaseId;
    }

    public String getProtectedValues() {
        return protectedValues;
    }
}
