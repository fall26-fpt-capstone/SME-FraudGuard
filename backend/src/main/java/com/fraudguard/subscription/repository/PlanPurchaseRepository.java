package com.fraudguard.subscription.repository;
import com.fraudguard.subscription.entity.PlanPurchase;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;
import java.util.*;
public interface PlanPurchaseRepository extends JpaRepository<PlanPurchase,UUID> {
    Optional<PlanPurchase> findByWorkspaceIdAndRequestId(UUID workspaceId,UUID requestId);
    Optional<PlanPurchase> findByIdAndWorkspaceId(UUID id,UUID workspaceId);
    Optional<PlanPurchase> findByReference(String reference);
    @Lock(LockModeType.PESSIMISTIC_WRITE) @Query("select p from PlanPurchase p where p.reference=:reference")
    Optional<PlanPurchase> lockByReference(String reference);
    boolean existsByMerchantCodeAndProviderTransactionNoAndIdNot(String merchantCode,String providerTransactionNo,UUID id);
    Page<PlanPurchase> findByWorkspaceIdOrderByCreatedAtDescIdDesc(UUID workspaceId,Pageable pageable);
}
