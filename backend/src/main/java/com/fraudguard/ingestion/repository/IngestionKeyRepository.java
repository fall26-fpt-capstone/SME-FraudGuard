package com.fraudguard.ingestion.repository;

import com.fraudguard.ingestion.entity.IngestionKey;

import org.springframework.data.jpa.repository.*;

import java.util.*;

public interface IngestionKeyRepository extends JpaRepository<IngestionKey, UUID> {
    @Query("select k.workspaceId from IngestionKey k where k.keyHash=:hash and k.revokedAt is null")
    Optional<UUID> activeWorkspace(String hash);

    Optional<IngestionKey> findByKeyHash(String keyHash);

    Optional<IngestionKey> findByIdAndWorkspaceId(UUID id, UUID workspaceId);

    List<IngestionKey> findByWorkspaceIdOrderByIssuedAtDesc(UUID workspaceId);
}
