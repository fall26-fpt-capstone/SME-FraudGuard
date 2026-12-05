package com.fraudguard.configuration.repository;

import com.fraudguard.configuration.entity.RuleLibraryEntry;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface RuleLibraryRepository extends JpaRepository<RuleLibraryEntry, UUID> {
    Optional<RuleLibraryEntry> findByIdAndWorkspaceId(UUID id, UUID workspaceId);

    Page<RuleLibraryEntry> findByWorkspaceIdAndDeletedFalseOrderByUpdatedAtDescIdDesc(
            UUID workspaceId, Pageable page);
}
