package com.fraudguard.detection.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "ai_connection_settings")
public class AiConnectionSetting {
    @Id private UUID id;
    private boolean enabled;
    @Version private long version;
    private Instant updatedAt;
    private UUID updatedBy;

    protected AiConnectionSetting() {}

    public void update(boolean enabled, UUID actor, Instant now) {
        this.enabled = enabled;
        updatedBy = actor;
        updatedAt = now;
    }
    public boolean isEnabled() { return enabled; }
    public long getVersion() { return version; }
    public Instant getUpdatedAt() { return updatedAt; }
    public UUID getUpdatedBy() { return updatedBy; }
}
