package com.fraudguard.auth.repository;

import com.fraudguard.auth.entity.RecoveryMail;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;

import java.time.Instant;
import java.util.*;

public interface RecoveryMailRepository extends JpaRepository<RecoveryMail, UUID> {
    @Query(
            "select m.id from RecoveryMail m where m.status in ('PENDING','RETRY') and"
                + " m.nextAttemptAt<=:now order by m.nextAttemptAt,m.id")
    List<UUID> due(Instant now, Pageable page);

    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from RecoveryMail m where m.id=:id")
    Optional<RecoveryMail> forUpdate(UUID id);
}
