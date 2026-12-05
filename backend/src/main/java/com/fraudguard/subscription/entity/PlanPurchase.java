package com.fraudguard.subscription.entity;

import com.fraudguard.subscription.dto.BillingPeriod;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity @Table(name="subscription_purchases")
public class PlanPurchase {
    @Id private UUID id;
    @Column(length=32) private String reference;
    private UUID workspaceId;
    private UUID requestedBy;
    private UUID requestId;
    private UUID offerId;
    @Column(length=120) private String offerName;
    private long offerVersion;
    @Enumerated(EnumType.STRING) private BillingPeriod period;
    @Column(precision=19,scale=4) private BigDecimal amount;
    @Column(length=3) private String currency;
    @Column(length=500) private String taxTreatment;
    @Column(length=8) private String merchantCode;
    @Column(length=16) private String status;
    private Instant createdAt;
    private Instant checkoutExpiresAt;
    @Column(columnDefinition="text") private String checkoutUrl;
    @Column(length=15) private String providerTransactionNo;
    @Column(length=2) private String responseCode;
    @Column(length=2) private String transactionStatus;
    private Instant paidAt;
    private Instant appliedFrom;
    private Instant appliedUntil;
    protected PlanPurchase() { }
    public PlanPurchase(UUID id,UUID workspace,UUID actor,UUID request,PlanOffer offer,BillingPeriod period,
            BigDecimal amount,String merchant,Instant created,Instant expires,String url) {
        this.id=id; reference=id.toString().replace("-",""); workspaceId=workspace; requestedBy=actor; requestId=request;
        offerId=offer.getId(); offerName=offer.getName(); offerVersion=offer.getVersion(); this.period=period;
        this.amount=amount; currency=offer.getCurrency(); taxTreatment=offer.getTaxTreatment(); merchantCode=merchant;
        status="PENDING"; createdAt=created; checkoutExpiresAt=expires; checkoutUrl=url;
    }
    public void confirm(String transactionNo,String response,String transactionState,Instant paid,Instant start,Instant expiry) {
        providerTransactionNo=transactionNo; responseCode=response; transactionStatus=transactionState;
        paidAt=paid; status="PAID"; appliedFrom=start; appliedUntil=expiry;
    }
    public void unsuccessful(String status,String response,String transactionState) {
        this.status=status; responseCode=response; transactionStatus=transactionState;
    }
    public UUID getId() { return id; }
    public String getReference() { return reference; }
    public UUID getWorkspaceId() { return workspaceId; }
    public UUID getRequestId() { return requestId; }
    public UUID getOfferId() { return offerId; }
    public String getOfferName() { return offerName; }
    public long getOfferVersion() { return offerVersion; }
    public BillingPeriod getPeriod() { return period; }
    public BigDecimal getAmount() { return amount; }
    public String getCurrency() { return currency; }
    public String getTaxTreatment() { return taxTreatment; }
    public String getMerchantCode() { return merchantCode; }
    public String getStatus() { return status; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getCheckoutExpiresAt() { return checkoutExpiresAt; }
    public String getCheckoutUrl() { return checkoutUrl; }
    public String getProviderTransactionNo() { return providerTransactionNo; }
    public Instant getPaidAt() { return paidAt; }
    public Instant getAppliedFrom() { return appliedFrom; }
    public Instant getAppliedUntil() { return appliedUntil; }
}
