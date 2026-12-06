package com.fraudguard.ingestion.repository;

import com.fraudguard.ingestion.entity.IngestedTransaction;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface IngestedTransactionRepository extends JpaRepository<IngestedTransaction, UUID> {
    Optional<IngestedTransaction> findByWorkspaceIdAndExternalIdHash(
            UUID workspaceId, String externalIdHash);

    Optional<IngestedTransaction> findByIdAndWorkspaceId(UUID id, UUID workspaceId);

    Page<IngestedTransaction> findByWorkspaceIdOrderByAcceptedAtDescIdDesc(
            UUID workspaceId, Pageable page);

    long countByWorkspaceId(UUID workspaceId);

    @org.springframework.data.jpa.repository.Query(
            "select count(x) from IngestedTransaction x where x.workspaceId=:workspace and"
                + " x.acceptedAt>=:from and x.acceptedAt<:to")
    long countPeriod(UUID workspace, java.time.Instant from, java.time.Instant to);
}
