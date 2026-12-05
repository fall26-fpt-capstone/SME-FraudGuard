package com.fraudguard.configuration.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="configuration_events")
public class ConfigurationEvent {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID actorId;
    private String action;
    private String reference;
    private Instant occurredAt;
    protected ConfigurationEvent() { }
    public ConfigurationEvent(UUID workspace, UUID actor, String action, String reference) {
        id=UUID.randomUUID(); workspaceId=workspace; actorId=actor; this.action=action;
        this.reference=reference; occurredAt=Instant.now();
    }
}
