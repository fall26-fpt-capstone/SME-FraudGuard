package com.fraudguard.investigation.entity;

import com.fraudguard.investigation.dto.request.CaseRequests.Conclusion;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "investigation_cases")
public class InvestigationCase {
    @Id private UUID id;
    private UUID workspaceId;
    @Version private Long version;
    private UUID createdBy;
    private UUID assignedTo;

    @Column(length = 20)
    private String status;

    @Column(columnDefinition = "text")
    private String protectedDetails;

    @Enumerated(EnumType.STRING)
    @Column(length = 32)
    private Conclusion conclusion;

    private Instant createdAt;
    private Instant updatedAt;

    protected InvestigationCase() {}

    public InvestigationCase(UUID id, UUID workspace, UUID actor, String details, Instant now) {
        this.id = id;
        workspaceId = workspace;
        createdBy = actor;
        status = "OPEN";
        protectedDetails = details;
        createdAt = now;
        updatedAt = now;
    }

    public void assign(UUID user, Instant now) {
        assignedTo = user;
        status = "INVESTIGATING";
        updatedAt = now;
    }

    public void touch(Instant now) {
        updatedAt = now;
    }

    public void submit(Instant now) {
        status = "PENDING_REVIEW";
        updatedAt = now;
    }

    public void review(boolean approved, Conclusion conclusion, Instant now) {
        status = approved ? "CLOSED" : "INVESTIGATING";
        this.conclusion = approved ? conclusion : null;
        updatedAt = now;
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

    public UUID getCreatedBy() {
        return createdBy;
    }

    public UUID getAssignedTo() {
        return assignedTo;
    }

    public String getStatus() {
        return status;
    }

    public String getProtectedDetails() {
        return protectedDetails;
    }

    public Conclusion getConclusion() {
        return conclusion;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
