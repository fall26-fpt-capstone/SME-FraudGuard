package com.fraudguard.ingestion.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "ingestion_imports")
public class ImportBatch {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID submittedBy;
    private UUID releaseId;

    @Column(length = 16)
    private String status;

    private int total;
    private int accepted;
    private int duplicates;
    private int errors;

    @Column(columnDefinition = "text")
    private String results;

    private Instant createdAt;
    private Instant completedAt;

    protected ImportBatch() {}

    public ImportBatch(UUID workspace, UUID actor, UUID release, int total, Instant now) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        submittedBy = actor;
        releaseId = release;
        this.total = total;
        status = "PROCESSING";
        results = "[]";
        createdAt = now;
    }

    public void progress(
            int accepted, int duplicates, int errors, String results, Instant completed) {
        this.accepted = accepted;
        this.duplicates = duplicates;
        this.errors = errors;
        this.results = results;
        if (completed != null) {
            completedAt = completed;
            status = "COMPLETED";
        }
    }

    public UUID getId() {
        return id;
    }

    public void fail(Instant now) {
        status = "FAILED";
        completedAt = now;
    }

    public UUID getWorkspaceId() {
        return workspaceId;
    }

    public UUID getReleaseId() {
        return releaseId;
    }

    public String getStatus() {
        return status;
    }

    public int getTotal() {
        return total;
    }

    public int getAccepted() {
        return accepted;
    }

    public int getDuplicates() {
        return duplicates;
    }

    public int getErrors() {
        return errors;
    }

    public String getResults() {
        return results;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }
}
