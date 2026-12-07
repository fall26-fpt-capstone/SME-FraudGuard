package com.fraudguard.auth.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "auth_recovery_events")
public class RecoveryEvent {
    @Id private UUID id;
    private UUID accountId;
    private UUID workspaceId;

    @Column(length = 32)
    private String action;

    private Instant occurredAt;

    protected RecoveryEvent() {}

    public RecoveryEvent(Account a, String action, Instant now) {
        id = UUID.randomUUID();
        accountId = a.getId();
        workspaceId = a.getWorkspaceId();
        this.action = action;
        occurredAt = now;
    }
}
