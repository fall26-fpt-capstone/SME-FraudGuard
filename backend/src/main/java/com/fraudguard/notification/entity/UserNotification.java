package com.fraudguard.notification.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "user_notifications")
public class UserNotification {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID recipientId;

    @Column(length = 40)
    private String kind;

    private UUID referenceId;
    private Instant createdAt;
    private Instant readAt;

    protected UserNotification() {}

    public UserNotification(
            UUID workspace, UUID recipient, String kind, UUID reference, Instant now) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        recipientId = recipient;
        this.kind = kind;
        referenceId = reference;
        createdAt = now;
    }

    public void read(Instant now) {
        if (readAt == null) readAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getRecipientId() {
        return recipientId;
    }

    public String getKind() {
        return kind;
    }

    public UUID getReferenceId() {
        return referenceId;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getReadAt() {
        return readAt;
    }
}
