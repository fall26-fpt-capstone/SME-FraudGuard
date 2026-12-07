package com.fraudguard.configuration.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "operating_configurations")
public class OperatingConfiguration {
    @Id private UUID workspaceId;
    private UUID releaseId;
    private UUID applicationId;
    private Instant appliedAt;

    protected OperatingConfiguration() {}

    public OperatingConfiguration(UUID workspace, UUID release, UUID application, Instant now) {
        workspaceId = workspace;
        replace(release, application, now);
    }

    public void replace(UUID release, UUID application, Instant now) {
        releaseId = release;
        applicationId = application;
        appliedAt = now;
    }

    public UUID getReleaseId() {
        return releaseId;
    }

    public UUID getApplicationId() {
        return applicationId;
    }

    public Instant getAppliedAt() {
        return appliedAt;
    }
}
