package com.fraudguard.configuration.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "configuration_applications")
public class ConfigurationApplication {
    @Id private UUID id;
    private UUID workspaceId;
    @Version private Long version;
    private UUID baseReleaseId;
    private UUID releaseId;

    @Column(length = 24)
    private String status;

    @Column(length = 2000)
    private String confirmationReference;

    private UUID submittedBy;
    private Instant submittedAt;
    private UUID reviewedBy;
    private Instant reviewedAt;
    private UUID appliedBy;
    private Instant appliedAt;

    protected ConfigurationApplication() {}

    public ConfigurationApplication(
            UUID workspace, UUID base, UUID release, String reference, UUID actor, Instant now) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        baseReleaseId = base;
        releaseId = release;
        confirmationReference = reference;
        submittedBy = actor;
        submittedAt = now;
        status = "SUBMITTED";
    }

    public void review(UUID actor, boolean approved, Instant now) {
        reviewedBy = actor;
        reviewedAt = now;
        status = approved ? "APPROVED" : "RETURNED";
    }

    public void changes() {
        status = "CHANGES_REQUESTED";
    }

    public void supersede() {
        status = "SUPERSEDED";
    }

    public void apply(UUID actor, Instant now) {
        appliedBy = actor;
        appliedAt = now;
        status = "APPLIED";
    }

    public UUID getId() {
        return id;
    }

    public UUID getWorkspaceId() {
        return workspaceId;
    }

    public Long getVersion() {
        return version;
    }

    public UUID getBaseReleaseId() {
        return baseReleaseId;
    }

    public UUID getReleaseId() {
        return releaseId;
    }

    public String getStatus() {
        return status;
    }

    public String getConfirmationReference() {
        return confirmationReference;
    }

    public UUID getSubmittedBy() {
        return submittedBy;
    }

    public Instant getSubmittedAt() {
        return submittedAt;
    }

    public UUID getReviewedBy() {
        return reviewedBy;
    }

    public Instant getReviewedAt() {
        return reviewedAt;
    }

    public UUID getAppliedBy() {
        return appliedBy;
    }

    public Instant getAppliedAt() {
        return appliedAt;
    }
}
