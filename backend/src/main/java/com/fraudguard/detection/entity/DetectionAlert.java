package com.fraudguard.detection.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "detection_alerts")
public class DetectionAlert {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID transactionId;
    private UUID attemptId;

    @Column(length = 10)
    private String source;

    @Column(columnDefinition = "text")
    private String evidence;

    private Instant createdAt;
    @Version private Long version;
    private boolean flagged;

    public Long getVersion() {
        return version;
    }

    public boolean isFlagged() {
        return flagged;
    }

    public void flag(boolean value) {
        flagged = value;
    }

    protected DetectionAlert() {}

    public DetectionAlert(
            UUID workspace,
            UUID transaction,
            UUID attempt,
            String source,
            String evidence,
            Instant now) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        transactionId = transaction;
        attemptId = attempt;
        this.source = source;
        this.evidence = evidence;
        createdAt = now;
    }

    public UUID getWorkspaceId() { return workspaceId; }

    public UUID getId() {
        return id;
    }

    public UUID getTransactionId() {
        return transactionId;
    }

    public UUID getAttemptId() {
        return attemptId;
    }

    public String getSource() {
        return source;
    }

    public String getEvidence() {
        return evidence;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
