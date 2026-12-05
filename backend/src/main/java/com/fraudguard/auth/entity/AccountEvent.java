package com.fraudguard.auth.entity;

import com.fraudguard.auth.dto.response.Role;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "auth_account_events")
public class AccountEvent {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID accountId;
    private UUID actorId;

    @Column(length = 32)
    private String action;

    @Column(length = 2000)
    private String confirmationReference;

    @Column(length = 254)
    private String requester;

    @Enumerated(EnumType.STRING)
    @Column(length = 32)
    private Role role;

    private boolean enabled;
    private long accountVersion;
    private Instant occurredAt;

    protected AccountEvent() {}

    public AccountEvent(
            UUID workspace,
            UUID account,
            UUID actor,
            String action,
            String reference,
            String requester,
            Role role,
            boolean enabled,
            long version,
            Instant now) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        accountId = account;
        actorId = actor;
        this.action = action;
        confirmationReference = reference;
        this.requester = requester;
        occurredAt = now;
        this.role = role;
        this.enabled = enabled;
        accountVersion = version;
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

    public String getConfirmationReference() {
        return confirmationReference;
    }

    public String getRequester() {
        return requester;
    }

    public Role getRole() {
        return role;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public long getAccountVersion() {
        return accountVersion;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }
}
