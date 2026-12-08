package com.fraudguard.subscription.service;

import com.fraudguard.subscription.dto.response.PlatformSubscriptionMetrics;
import java.time.Instant;

public interface SubscriptionAnalyticsService {
    PlatformSubscriptionMetrics platformMetrics(Instant from, Instant to, String currency, Instant at);
}
