package com.fraudguard.subscription.repository;

import com.fraudguard.subscription.entity.SubscriptionEvent;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface SubscriptionAnalyticsRepository extends Repository<SubscriptionEvent, UUID> {
    interface RevenueRow {
        LocalDate getDate();
        String getSource();
        BigDecimal getAmount();
        long getEvents();
    }

    @Query(value = """
            select cast(occurred_at at time zone 'Asia/Ho_Chi_Minh' as date) as date,
                   cast(details as jsonb)->>'source' as source,
                   sum(cast(cast(details as jsonb)->>'amount' as numeric)) as amount,
                   count(*) as events
            from subscription_events
            where action = 'REVENUE_RECOGNIZED' and occurred_at >= :from and occurred_at < :to
              and cast(details as jsonb)->>'currency' = :currency
            group by 1, 2 order by 1, 2
            """, nativeQuery = true)
    List<RevenueRow> revenue(Instant from, Instant to, String currency);

    @Query(value = """
            select count(distinct workspace_id) from subscription_terms
            where starts_at <= :at and expires_at > :at
            """, nativeQuery = true)
    long activeSubscriptions(Instant at);

    @Query(value = """
            select count(distinct t.workspace_id) from subscription_terms t
            where t.expires_at <= :at and not exists (
                select 1 from subscription_terms v where v.workspace_id = t.workspace_id
                and v.starts_at <= :at and v.expires_at > :at)
            """, nativeQuery = true)
    long expiredSubscriptions(Instant at);

    @Query(value = "select count(*) from subscription_plan_offers where available = true and deleted = false",
            nativeQuery = true)
    long availableOffers();
}
