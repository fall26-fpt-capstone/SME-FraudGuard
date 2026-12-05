package com.fraudguard.subscription.repository;
import com.fraudguard.subscription.entity.SubscriptionTerm;
import org.springframework.data.jpa.repository.*;
import java.time.Instant;
import java.util.*;
public interface SubscriptionTermRepository extends JpaRepository<SubscriptionTerm,UUID> {
    Optional<SubscriptionTerm> findFirstByWorkspaceIdOrderByExpiresAtDesc(UUID workspaceId);
    @Query("select t from SubscriptionTerm t where t.workspaceId=:workspace and t.startsAt<=:at and t.expiresAt>:at order by t.startsAt desc")
    List<SubscriptionTerm> validAt(UUID workspace,Instant at);
}
