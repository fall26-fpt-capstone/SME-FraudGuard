package com.fraudguard.subscription.repository;
import com.fraudguard.subscription.entity.SubscriptionEvent;
import org.springframework.data.repository.Repository;
import java.util.UUID;
public interface SubscriptionEventRepository extends Repository<SubscriptionEvent,UUID> { SubscriptionEvent save(SubscriptionEvent event); }
