package com.fraudguard.configuration.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "configuration_application_events")
public class ConfigurationApplicationEvent {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID applicationId;
    private UUID actorId;

    @Column(length = 40)
    private String action;

    private long applicationVersion;

    @Column(length = 2000)
    private String note;

    private Instant occurredAt;

    protected ConfigurationApplicationEvent() {}

    public ConfigurationApplicationEvent(
            ConfigurationApplication app, UUID actor, String action, String note, Instant now) {
        id = UUID.randomUUID();
        workspaceId = app.getWorkspaceId();
        applicationId = app.getId();
        actorId = actor;
        this.action = action;
        applicationVersion = app.getVersion();
        this.note = note;
        occurredAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getActorId() {
        return actorId;
    }

    public String getAction() {
        return action;
    }

    public long getApplicationVersion() {
        return applicationVersion;
    }

    public String getNote() {
        return note;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }
}
