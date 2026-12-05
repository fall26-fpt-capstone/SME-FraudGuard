package com.fraudguard.subscription.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="subscription_terms")
public class SubscriptionTerm {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID offerId;
    @Column(length=120) private String offerName;
    @Column(length=16) private String source;
    private UUID sourceId;
    private Instant startsAt;
    private Instant expiresAt;
    protected SubscriptionTerm() { }
    public SubscriptionTerm(UUID workspace,UUID offer,String name,String source,UUID sourceId,Instant start,Instant end) {
        id=UUID.randomUUID(); workspaceId=workspace; offerId=offer; offerName=name;
        this.source=source; this.sourceId=sourceId; startsAt=start; expiresAt=end;
    }
    public UUID getId() { return id; }
    public UUID getWorkspaceId() { return workspaceId; }
    public Instant getStartsAt() { return startsAt; }
    public Instant getExpiresAt() { return expiresAt; }
}
