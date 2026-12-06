package com.fraudguard.ingestion.repository;

import com.fraudguard.ingestion.entity.ImportBatch;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface ImportBatchRepository extends JpaRepository<ImportBatch, UUID> {
    Optional<ImportBatch> findByIdAndWorkspaceId(UUID id, UUID workspaceId);

    Page<ImportBatch> findByWorkspaceIdOrderByCreatedAtDescIdDesc(UUID workspaceId, Pageable page);

    @org.springframework.data.jpa.repository.Query(
            "select count(x) from ImportBatch x where x.status=:value and x.createdAt>=:from and"
                + " x.createdAt<:to")
    long operationalCount(String value, java.time.Instant from, java.time.Instant to);
}
