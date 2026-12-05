package com.fraudguard.subscription.entity;

import com.fraudguard.subscription.dto.BillingPeriod;
import com.fraudguard.subscription.dto.response.PlanType;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="workspace_plan_allocations")
public class InitialPlanAllocation {
    @Id private UUID workspaceId;
    @Version private Long version;
    private UUID offerId;
    @Column(length=120) private String offerName;
    @Enumerated(EnumType.STRING) private PlanType planType;
    @Enumerated(EnumType.STRING) private BillingPeriod period;
    private UUID allocatedBy;
    private Instant allocatedAt;
    protected InitialPlanAllocation() { }
    public InitialPlanAllocation(UUID workspaceId) { this.workspaceId=workspaceId; }
    public void allocate(PlanOffer offer,BillingPeriod period,UUID actor,Instant now) {
        offerId=offer.getId(); offerName=offer.getName(); planType=offer.getPlanType(); this.period=period; allocatedBy=actor; allocatedAt=now;
    }
    public UUID getWorkspaceId() { return workspaceId; }
    public Long getVersion() { return version; }
    public UUID getOfferId() { return offerId; }
    public String getOfferName() { return offerName; }
    public PlanType getPlanType() { return planType; }
    public BillingPeriod getPeriod() { return period; }
    public UUID getAllocatedBy() { return allocatedBy; }
    public Instant getAllocatedAt() { return allocatedAt; }
}
