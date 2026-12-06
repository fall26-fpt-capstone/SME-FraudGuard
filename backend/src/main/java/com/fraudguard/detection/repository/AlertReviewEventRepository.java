package com.fraudguard.detection.repository;

import com.fraudguard.detection.entity.AlertReviewEvent;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface AlertReviewEventRepository extends JpaRepository<AlertReviewEvent, UUID> {
    Page<AlertReviewEvent> findByAlertIdOrderByAlertVersionAsc(UUID alertId, Pageable page);
}
