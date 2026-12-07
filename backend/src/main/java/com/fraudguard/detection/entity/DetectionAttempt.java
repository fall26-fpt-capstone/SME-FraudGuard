package com.fraudguard.detection.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "detection_attempts")
public class DetectionAttempt {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID transactionId;
    private UUID releaseId;
    private Instant transactionTime;

    @Column(length = 20)
    private String source;

    @Column(length = 10)
    private String outcome;

    @Column(length = 100)
    private String evaluatorVersion;

    @Column(length = 100)
    private String modelVersion;

    @Column(columnDefinition = "text")
    private String evidence;

    private Instant createdAt;

    protected DetectionAttempt() {}

    public DetectionAttempt(
            UUID workspace,
            UUID transaction,
            UUID release,
            Instant time,
            String source,
            String outcome,
            String evaluator,
            String model,
            String evidence,
            Instant now) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        transactionId = transaction;
        releaseId = release;
        transactionTime = time;
        this.source = source;
        this.outcome = outcome;
        evaluatorVersion = evaluator;
        modelVersion = model;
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

    public UUID getReleaseId() {
        return releaseId;
    }

    public String getSource() {
        return source;
    }

    public String getOutcome() {
        return outcome;
    }

    public String getEvaluatorVersion() {
        return evaluatorVersion;
    }

    public String getModelVersion() {
        return modelVersion;
    }

    public String getEvidence() {
        return evidence;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
