package com.fraudguard.subscription.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fraudguard.subscription.dto.BillingPeriod;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;

public final class SubscriptionResponses {
    private SubscriptionResponses() { }
    public record Allocation(UUID workspaceId,long version,UUID offerId,String offerName,PlanType planType,
                             BillingPeriod period,UUID allocatedBy,Instant allocatedAt) { }
    public record Current(UUID workspaceId,String activationState,PlanType planType,Instant activatedAt,
                          Instant validFrom,Instant validUntil,boolean canUseAi,boolean canCreateCases,
                          boolean canPurchase,boolean gatewayAvailable,Allocation initialAllocation) { }
    @Schema(name="PlanPurchaseResponse")
    public record Purchase(UUID id,UUID requestId,UUID offerId,String offerName,long offerVersion,BillingPeriod period,
                           BigDecimal amount,String currency,String taxTreatment,String status,Instant createdAt,
                           Instant checkoutExpiresAt,String checkoutUrl,String providerTransactionNo,
                           Instant paidAt,Instant appliedFrom,Instant appliedUntil) { }
    public record Purchases(List<Purchase> items,int page,int size,long totalElements,int totalPages) { }
    public record Entitlement(UUID workspaceId,PlanType planType,Instant validFrom,Instant validUntil) { }
    public record Ipn(@JsonProperty("RspCode") String code,@JsonProperty("Message") String message) { }
    public record PaymentReturn(UUID purchaseId,String status,boolean entitlementApplied) { }
}
