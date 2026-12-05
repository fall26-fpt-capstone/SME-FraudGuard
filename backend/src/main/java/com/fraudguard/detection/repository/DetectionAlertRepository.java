package com.fraudguard.detection.repository;

import com.fraudguard.detection.entity.DetectionAlert;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface DetectionAlertRepository extends JpaRepository<DetectionAlert, UUID> {
    Page<DetectionAlert> findByWorkspaceIdOrderByCreatedAtDescIdDesc(
            UUID workspaceId, Pageable page);

    Optional<DetectionAlert> findByIdAndWorkspaceId(UUID id, UUID workspaceId);

    long countByWorkspaceId(UUID workspaceId);
}
