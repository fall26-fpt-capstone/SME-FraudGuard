package com.fraudguard.configuration.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name = "configuration_releases")
public class ConfigurationRelease {
    @Id private UUID id;
    private UUID workspaceId;
    private long number;
    private long draftVersion;
    @JdbcTypeCode(SqlTypes.JSON) @Column(nullable=false, columnDefinition="jsonb") private String snapshot;
    private UUID readinessBy;
    private Instant readinessAt;
    private String confirmationReference;
    protected ConfigurationRelease() { }
    public ConfigurationRelease(UUID id, UUID workspace, long number, long draftVersion, String snapshot) {
        this.id=id; workspaceId=workspace; this.number=number; this.draftVersion=draftVersion; this.snapshot=snapshot;
    }
    public void ready(UUID actor, String reference) {
        readinessBy=actor; readinessAt=Instant.now(); confirmationReference=reference;
    }
    public UUID getId() { return id; }
    public UUID getWorkspaceId() { return workspaceId; }
    public long getNumber() { return number; }
    public String getSnapshot() { return snapshot; }
    public UUID getReadinessBy() { return readinessBy; }
    public Instant getReadinessAt() { return readinessAt; }
    public String getConfirmationReference() { return confirmationReference; }
}
