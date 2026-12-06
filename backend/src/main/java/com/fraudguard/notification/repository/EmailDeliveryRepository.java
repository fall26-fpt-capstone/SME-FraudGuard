package com.fraudguard.notification.repository;

import com.fraudguard.notification.entity.EmailDelivery;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;

import java.time.Instant;
import java.util.*;

public interface EmailDeliveryRepository extends JpaRepository<EmailDelivery, UUID> {
    @Query(
            "select e.id from EmailDelivery e where e.status in ('PENDING','RETRY') and"
                + " e.nextAttemptAt<=:now order by e.nextAttemptAt,e.id")
    List<UUID> due(Instant now, Pageable page);

    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from EmailDelivery e where e.id=:id")
    Optional<EmailDelivery> forUpdate(UUID id);
}
