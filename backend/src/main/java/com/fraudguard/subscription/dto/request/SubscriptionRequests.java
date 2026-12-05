package com.fraudguard.subscription.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fraudguard.subscription.dto.BillingPeriod;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.*;
import java.util.UUID;

public final class SubscriptionRequests {
    private SubscriptionRequests() { }
    public interface Input {
        @JsonAnySetter default void rejectUnknown(String name,Object value) { throw new IllegalArgumentException("Unknown subscription property"); }
    }
    public record Allocate(@PositiveOrZero Long version, @NotNull UUID offerId,
                           @NotNull @PositiveOrZero Long offerVersion, BillingPeriod period) implements Input { }
    @Schema(name="CreatePlanPurchaseRequest")
    public record Purchase(@NotNull UUID requestId, @NotNull UUID offerId,
                           @NotNull @PositiveOrZero Long offerVersion, @NotNull BillingPeriod period) implements Input { }
}
