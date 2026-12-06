package com.fraudguard.notification.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "notification_email_deliveries")
public class EmailDelivery {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID recipientId;
    @Version private Long version;

    @Column(length = 16)
    private String status;

    private int attempts;
    private Instant nextAttemptAt;
    private Instant submittedAt;

    @Column(length = 40)
    private String failureCode;

    protected EmailDelivery() {}

    public EmailDelivery(UUID id, UUID workspace, UUID recipient, Instant now) {
        this.id = id;
        workspaceId = workspace;
        recipientId = recipient;
        status = "PENDING";
        nextAttemptAt = now;
    }

    public void sent(Instant now) {
        attempts++;
        status = "SUBMITTED";
        submittedAt = now;
        nextAttemptAt = null;
        failureCode = null;
    }

    public void failed(Instant now) {
        attempts++;
        status = attempts >= 5 ? "FAILED" : "RETRY";
        failureCode = "DELIVERY_FAILED";
        nextAttemptAt = attempts >= 5 ? null : now.plusSeconds(60L * (1L << attempts));
    }

    public void cancel() {
        status = "CANCELLED";
        nextAttemptAt = null;
        failureCode = "RECIPIENT_UNAVAILABLE";
    }

    public void retry(Instant now) {
        status = "PENDING";
        attempts = 0;
        failureCode = null;
        nextAttemptAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getWorkspaceId() {
        return workspaceId;
    }

    public UUID getRecipientId() {
        return recipientId;
    }

    public Long getVersion() {
        return version;
    }

    public String getStatus() {
        return status;
    }

    public int getAttempts() {
        return attempts;
    }

    public Instant getNextAttemptAt() {
        return nextAttemptAt;
    }

    public Instant getSubmittedAt() {
        return submittedAt;
    }

    public String getFailureCode() {
        return failureCode;
    }
}
