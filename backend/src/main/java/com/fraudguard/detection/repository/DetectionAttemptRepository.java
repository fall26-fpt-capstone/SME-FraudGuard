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

    @org.springframework.data.jpa.repository.Query(
            "select count(x) from DetectionAttempt x where x.workspaceId=:workspace and"
                + " x.createdAt>=:from and x.createdAt<:to")
    long countPeriod(UUID workspace, java.time.Instant from, java.time.Instant to);

    @org.springframework.data.jpa.repository.Query(
            "select count(x) from DetectionAttempt x where x.workspaceId=:workspace and"
                + " x.createdAt>=:from and x.createdAt<:to and x.outcome='ABNORMAL'")
    long countAbnormalPeriod(UUID workspace, java.time.Instant from, java.time.Instant to);

    @org.springframework.data.jpa.repository.Query(
            "select count(x) from DetectionAttempt x where x.source=:value and x.createdAt>=:from"
                + " and x.createdAt<:to")
    long operationalCount(String value, java.time.Instant from, java.time.Instant to);
}
