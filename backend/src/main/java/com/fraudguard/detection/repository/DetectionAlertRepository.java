package com.fraudguard.detection.repository;

import com.fraudguard.detection.entity.DetectionAlert;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface DetectionAlertRepository extends JpaRepository<DetectionAlert, UUID> {
    Page<DetectionAlert> findByWorkspaceIdOrderByCreatedAtDescIdDesc(
            UUID workspaceId, Pageable page);

    Optional<DetectionAlert> findByIdAndWorkspaceId(UUID id, UUID workspaceId);

    @org.springframework.data.jpa.repository.Lock(
            jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query(
            "select a from DetectionAlert a where a.id=:id and a.workspaceId=:workspace")
    Optional<DetectionAlert> forUpdate(UUID id, UUID workspace);

    long countByWorkspaceId(UUID workspaceId);
}
