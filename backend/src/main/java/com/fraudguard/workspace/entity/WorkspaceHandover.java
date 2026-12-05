package com.fraudguard.workspace.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name = "workspace_handovers")
public class WorkspaceHandover {
    @Id private UUID workspaceId;
    @Version private Long version;
    private Long draftVersion;
    private Long specificationVersion;
    private UUID releaseId;
    private UUID readyBy;
    private Instant readyAt;
    private UUID approvedBy;
    private Instant approvedAt;
    private UUID activatedBy;
    private Instant activatedAt;
    @Column(length = 2000) private String comment;
    protected WorkspaceHandover() { }
    public WorkspaceHandover(UUID workspaceId) { this.workspaceId = workspaceId; }
    public void configurationSaved(long draft, long specification) {
        draftVersion = draft; specificationVersion = specification; clearReadiness(); comment = null;
    }
    private void clearReadiness() {
        releaseId = null; readyBy = null; readyAt = null; approvedBy = null; approvedAt = null;
    }
    public void ready(UUID release, UUID actor, Instant now) {
        releaseId = release; readyBy = actor; readyAt = now; approvedBy = null; approvedAt = null; comment = null;
    }
    public void approve(UUID actor, Instant now, String note) { approvedBy = actor; approvedAt = now; comment = note; }
    public void requestChanges(String note) { clearReadiness(); comment = note; }
    public void activate(UUID actor, Instant now) { activatedBy = actor; activatedAt = now; }
    public UUID getWorkspaceId() { return workspaceId; }
    public Long getVersion() { return version; }
    public Long getDraftVersion() { return draftVersion; }
    public Long getSpecificationVersion() { return specificationVersion; }
    public UUID getReleaseId() { return releaseId; }
    public UUID getReadyBy() { return readyBy; }
    public Instant getReadyAt() { return readyAt; }
    public UUID getApprovedBy() { return approvedBy; }
    public Instant getApprovedAt() { return approvedAt; }
    public UUID getActivatedBy() { return activatedBy; }
    public Instant getActivatedAt() { return activatedAt; }
    public String getComment() { return comment; }
}
