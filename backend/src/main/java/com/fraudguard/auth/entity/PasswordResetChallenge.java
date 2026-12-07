package com.fraudguard.auth.entity;

import jakarta.persistence.*;

import java.time.*;
import java.util.UUID;

@Entity
@Table(name = "auth_password_resets")
public class PasswordResetChallenge {
    @Id private UUID accountId;
    private long generation;

    @Column(length = 64)
    private String tokenHash;

    private Instant expiresAt;
    private long accessRevision;
    private long credentialRevision;
    private Instant lastRequestedAt;
    private Instant windowStartedAt;
    private int requests;

    protected PasswordResetChallenge() {}

    public PasswordResetChallenge(UUID account) {
        accountId = account;
    }

    public boolean request(Account a, Instant now) {
        if (lastRequestedAt != null && now.isBefore(lastRequestedAt.plusSeconds(60))) return false;
        if (windowStartedAt == null || !now.isBefore(windowStartedAt.plusSeconds(3600))) {
            windowStartedAt = now;
            requests = 0;
        }
        if (requests >= 5) return false;
        requests++;
        lastRequestedAt = now;
        generation++;
        tokenHash = null;
        expiresAt = null;
        accessRevision = a.getAccessRevision();
        credentialRevision = a.getCredentialRevision();
        return true;
    }

    public boolean matches(Account a) {
        return accessRevision == a.getAccessRevision()
                && credentialRevision == a.getCredentialRevision();
    }

    public void issue(String hash, Instant expires) {
        tokenHash = hash;
        expiresAt = expires;
    }

    public void consume() {
        generation++;
        tokenHash = null;
        expiresAt = null;
    }

    public long getGeneration() {
        return generation;
    }

    public String getTokenHash() {
        return tokenHash;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public Instant getLastRequestedAt() {
        return lastRequestedAt;
    }
}
