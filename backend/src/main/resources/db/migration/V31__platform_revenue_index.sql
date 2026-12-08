-- Platform reporting filters by recognition time without an enterprise predicate.
CREATE INDEX subscription_events_revenue_time ON subscription_events(occurred_at)
    WHERE action = 'REVENUE_RECOGNIZED';
