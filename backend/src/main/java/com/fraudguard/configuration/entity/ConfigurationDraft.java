package com.fraudguard.configuration.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name = "configuration_drafts")
public class ConfigurationDraft {
    @Id private UUID workspaceId;
    @Version private Long version;
    private long specificationVersion;
    @JdbcTypeCode(SqlTypes.JSON) @Column(nullable=false, columnDefinition="jsonb") private String definition;
    private Instant updatedAt;
    protected ConfigurationDraft() { }
    public ConfigurationDraft(UUID workspace, long specification, String body) {
        workspaceId = workspace; update(specification, body);
    }
    public void update(long specification, String body) {
        specificationVersion = specification; definition = body; updatedAt = Instant.now();
    }
    public UUID getWorkspaceId() { return workspaceId; }
    public Long getVersion() { return version; }
    public long getSpecificationVersion() { return specificationVersion; }
    public String getDefinition() { return definition; }
    public Instant getUpdatedAt() { return updatedAt; }
}
