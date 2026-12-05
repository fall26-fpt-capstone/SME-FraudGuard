package com.fraudguard.ingestion.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "ingestion_keys")
public class IngestionKey {
    @Id private UUID id;
    private UUID workspaceId;

    @Column(length = 120)
    private String label;

    @Column(length = 64)
    private String keyHash;

    private UUID issuedBy;
    private Instant issuedAt;
    private UUID revokedBy;
    private Instant revokedAt;

    protected IngestionKey() {}

    public IngestionKey(UUID workspace, String label, String hash, UUID actor, Instant now) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        this.label = label;
        keyHash = hash;
        issuedBy = actor;
        issuedAt = now;
    }

    public void revoke(UUID actor, Instant now) {
        if (revokedAt == null) {
            revokedAt = now;
            revokedBy = actor;
        }
    }

    public UUID getId() {
        return id;
    }

    public UUID getWorkspaceId() {
        return workspaceId;
    }

    public String getLabel() {
        return label;
    }

    public Instant getIssuedAt() {
        return issuedAt;
    }

    public Instant getRevokedAt() {
        return revokedAt;
    }
}
