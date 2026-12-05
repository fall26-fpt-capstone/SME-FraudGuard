package com.fraudguard.subscription.repository;

import com.fraudguard.subscription.dto.response.PlanType;
import com.fraudguard.subscription.entity.PlanOffer;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;
import java.util.UUID;
import java.util.Optional;
import jakarta.persistence.LockModeType;

public interface PlanOfferRepository extends JpaRepository<PlanOffer, UUID> {
    @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select o from PlanOffer o where o.id=:id")
    Optional<PlanOffer> findForUpdate(UUID id);
    @Query("""
            select o from PlanOffer o
            where o.deleted = false and (:planType is null or o.planType = :planType)
              and (:available is null or o.available = :available)
              and locate(lower(:search), lower(o.name)) > 0
            """)
    Page<PlanOffer> search(String search, PlanType planType, Boolean available, Pageable pageable);
    @Query(value="""
        select exists(select 1 from workspace_plan_allocations where offer_id=:id)
            or exists(select 1 from subscription_purchases where offer_id=:id)
            or exists(select 1 from subscription_terms where offer_id=:id)
            or exists(select 1 from subscription_events
                where action='INITIAL_PLAN_ALLOCATED' and cast(details as jsonb)->>'offerId'=cast(:id as text))
        """, nativeQuery=true)
    boolean hasUsage(UUID id);
}
