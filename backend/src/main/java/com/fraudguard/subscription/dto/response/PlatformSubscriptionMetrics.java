package com.fraudguard.subscription.dto.response;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record PlatformSubscriptionMetrics(
        long activeSubscriptions,
        long expiredSubscriptions,
        long availableOffers,
        List<DailyRevenue> revenue) {
    public record DailyRevenue(LocalDate date, String source, BigDecimal amount, long events) { }
}
