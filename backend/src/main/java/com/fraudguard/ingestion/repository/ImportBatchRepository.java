package com.fraudguard.ingestion.repository;

import com.fraudguard.ingestion.entity.ImportBatch;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface ImportBatchRepository extends JpaRepository<ImportBatch, UUID> {
    Optional<ImportBatch> findByIdAndWorkspaceId(UUID id, UUID workspaceId);

    Page<ImportBatch> findByWorkspaceIdOrderByCreatedAtDescIdDesc(UUID workspaceId, Pageable page);
}
