package com.fraudguard.notification.repository;

import com.fraudguard.notification.entity.UserNotification;

import jakarta.persistence.LockModeType;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;

import java.util.*;

public interface UserNotificationRepository extends JpaRepository<UserNotification, UUID> {
    Page<UserNotification> findByRecipientIdOrderByCreatedAtDescIdDesc(
            UUID recipientId, Pageable page);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select n from UserNotification n where n.id=:id and n.recipientId=:recipient")
    Optional<UserNotification> forUpdate(UUID id, UUID recipient);
}
