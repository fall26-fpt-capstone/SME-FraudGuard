package com.fraudguard.detection.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

/** Platform audit metadata; deliberately separate from enterprise-scoped audit events. */
@Entity
@Table(name = "ai_connection_events")
public class AiConnectionEvent {
    @Id private UUID id;
    private UUID actorId;
    private String action;
    private long settingVersion;
    private Instant occurredAt;

    protected AiConnectionEvent() {}

    public AiConnectionEvent(UUID actor, boolean enabled, long version, Instant now) {
        id = UUID.randomUUID(); actorId = actor;
        action = enabled ? "AI_CONNECTION_ENABLED" : "AI_CONNECTION_DISABLED";
        settingVersion = version; occurredAt = now;
    }
}
