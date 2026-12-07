package com.fraudguard.auth.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "auth_recovery_mail")
public class RecoveryMail {
    @Id private UUID id;
    private UUID accountId;

    @Column(length = 24)
    private String kind;

    private long generation;

    @Column(length = 16)
    private String status;

    private int attempts;
    private Instant nextAttemptAt;
    private Instant createdAt;

    protected RecoveryMail() {}

    public RecoveryMail(UUID account, String kind, long generation, Instant now) {
        id = UUID.randomUUID();
        accountId = account;
        this.kind = kind;
        this.generation = generation;
        status = "PENDING";
        nextAttemptAt = now;
        createdAt = now;
    }

    public UUID getId() {
        return id;
    }

    public UUID getAccountId() {
        return accountId;
    }

    public String getKind() {
        return kind;
    }

    public long getGeneration() {
        return generation;
    }

    public String getStatus() {
        return status;
    }

    public Instant getNextAttemptAt() {
        return nextAttemptAt;
    }

    public void sent() {
        attempts++;
        status = "SUBMITTED";
        nextAttemptAt = null;
    }

    public void cancel() {
        status = "CANCELLED";
        nextAttemptAt = null;
    }

    public void failed(Instant now) {
        attempts++;
        status = attempts >= 5 ? "FAILED" : "RETRY";
        nextAttemptAt = attempts >= 5 ? null : now.plusSeconds(60L * (1L << attempts));
    }
}
