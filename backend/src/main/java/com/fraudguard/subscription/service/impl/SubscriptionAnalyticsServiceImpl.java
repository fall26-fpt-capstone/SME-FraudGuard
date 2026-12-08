package com.fraudguard.subscription.service.impl;

import com.fraudguard.subscription.dto.response.PlatformSubscriptionMetrics;
import com.fraudguard.subscription.dto.response.PlatformSubscriptionMetrics.DailyRevenue;
import com.fraudguard.subscription.repository.SubscriptionAnalyticsRepository;
import com.fraudguard.subscription.service.SubscriptionAnalyticsService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;

@Service
@Transactional(readOnly = true)
public class SubscriptionAnalyticsServiceImpl implements SubscriptionAnalyticsService {
    private final SubscriptionAnalyticsRepository repository;

    public SubscriptionAnalyticsServiceImpl(SubscriptionAnalyticsRepository repository) {
        this.repository = repository;
    }

    public PlatformSubscriptionMetrics platformMetrics(Instant from, Instant to, String currency, Instant at) {
        var revenue = repository.revenue(from, to, currency).stream()
                .map(r -> new DailyRevenue(r.getDate(), r.getSource(), r.getAmount(), r.getEvents()))
                .toList();
        return new PlatformSubscriptionMetrics(repository.activeSubscriptions(at),
                repository.expiredSubscriptions(at), repository.availableOffers(), revenue);
    }
}
