package com.fraudguard.configuration.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "rule_library_entries")
public class RuleLibraryEntry {
    @Id private UUID id;
    private UUID workspaceId;

    @Column(length = 100)
    private String ruleCode;

    @Version private Long version;

    @Column(columnDefinition = "text")
    private String definition;

    private boolean deleted;
    private UUID updatedBy;
    private Instant updatedAt;

    protected RuleLibraryEntry() {}

    public RuleLibraryEntry(
            UUID workspace, String code, String definition, UUID actor, Instant now) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        ruleCode = code;
        update(definition, actor, now);
    }

    public void update(String definition, UUID actor, Instant now) {
        this.definition = definition;
        updatedBy = actor;
        updatedAt = now;
    }

    public void delete(UUID actor, Instant now) {
        deleted = true;
        updatedBy = actor;
        updatedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public Long getVersion() {
        return version;
    }

    public String getRuleCode() {
        return ruleCode;
    }

    public String getDefinition() {
        return definition;
    }

    public boolean isDeleted() {
        return deleted;
    }

    public UUID getUpdatedBy() {
        return updatedBy;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
