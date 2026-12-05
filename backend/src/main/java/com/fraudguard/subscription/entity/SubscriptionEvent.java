package com.fraudguard.subscription.entity;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="subscription_events")
public class SubscriptionEvent {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID actorId;
    @Column(length=40) private String action;
    private UUID reference;
    private Instant occurredAt;
    @Column(columnDefinition="text") private String details;
    protected SubscriptionEvent() { }
    public SubscriptionEvent(UUID workspace,UUID actor,String action,UUID reference,String details,Instant now) {
        id=UUID.randomUUID(); workspaceId=workspace; actorId=actor; this.action=action; this.reference=reference; this.details=details; occurredAt=now;
    }
}
