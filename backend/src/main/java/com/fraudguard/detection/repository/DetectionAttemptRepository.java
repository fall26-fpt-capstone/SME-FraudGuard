package com.fraudguard.detection.repository;

import com.fraudguard.detection.entity.DetectionAttempt;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface DetectionAttemptRepository extends JpaRepository<DetectionAttempt, UUID> {
    List<DetectionAttempt> findByWorkspaceIdAndTransactionIdOrderByCreatedAtAsc(
            UUID workspaceId, UUID transactionId);

    Optional<DetectionAttempt> findByWorkspaceIdAndTransactionIdAndSource(
            UUID workspaceId, UUID transactionId, String source);

    long countByWorkspaceId(UUID workspaceId);

    long countByWorkspaceIdAndOutcome(UUID workspaceId, String outcome);
}
