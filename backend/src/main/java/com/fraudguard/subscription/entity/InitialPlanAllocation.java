package com.fraudguard.subscription.entity;

import com.fraudguard.subscription.dto.BillingPeriod;
import com.fraudguard.subscription.dto.response.PlanType;
import jakarta.persistence.*;
import java.math.BigDecimal;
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
    private Long offerVersion;
    @Column(precision=19,scale=4) private BigDecimal amount;
    @Column(length=3) private String currency;
    @Column(length=500) private String taxTreatment;
    protected InitialPlanAllocation() { }
    public InitialPlanAllocation(UUID workspaceId) { this.workspaceId=workspaceId; }
    public void allocate(PlanOffer offer,BillingPeriod period,UUID actor,Instant now) {
        offerId=offer.getId(); offerName=offer.getName(); planType=offer.getPlanType(); this.period=period; allocatedBy=actor; allocatedAt=now;
        offerVersion=offer.getVersion();
        amount=planType==PlanType.FREE?BigDecimal.ZERO:period==BillingPeriod.MONTH?offer.getMonthlyPrice():offer.getAnnualPrice();
        currency=offer.getCurrency(); taxTreatment=offer.getTaxTreatment();
    }
    public UUID getWorkspaceId() { return workspaceId; }
    public Long getVersion() { return version; }
    public UUID getOfferId() { return offerId; }
    public String getOfferName() { return offerName; }
    public PlanType getPlanType() { return planType; }
    public BillingPeriod getPeriod() { return period; }
    public UUID getAllocatedBy() { return allocatedBy; }
    public Instant getAllocatedAt() { return allocatedAt; }
    public Long getOfferVersion() { return offerVersion; }
    public BigDecimal getAmount() { return amount; }
    public String getCurrency() { return currency; }
    public String getTaxTreatment() { return taxTreatment; }
}
