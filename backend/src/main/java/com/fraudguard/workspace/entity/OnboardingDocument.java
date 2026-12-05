package com.fraudguard.workspace.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "onboarding_documents")
public class OnboardingDocument {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID uploadedBy;
    private Instant uploadedAt;
    private long byteSize;

    @Column(columnDefinition = "text")
    private String protectedDocument;

    protected OnboardingDocument() {}

    public OnboardingDocument(
            UUID id, UUID workspace, UUID actor, long size, String protectedDocument, Instant now) {
        this.id = id;
        workspaceId = workspace;
        uploadedBy = actor;
        byteSize = size;
        this.protectedDocument = protectedDocument;
        uploadedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getWorkspaceId() {
        return workspaceId;
    }

    public UUID getUploadedBy() {
        return uploadedBy;
    }

    public Instant getUploadedAt() {
        return uploadedAt;
    }

    public long getByteSize() {
        return byteSize;
    }

    public String getProtectedDocument() {
        return protectedDocument;
    }
}
