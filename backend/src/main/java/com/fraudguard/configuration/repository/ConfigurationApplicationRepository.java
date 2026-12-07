package com.fraudguard.configuration.repository;

import com.fraudguard.configuration.entity.ConfigurationApplication;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface ConfigurationApplicationRepository
        extends JpaRepository<ConfigurationApplication, UUID> {
    Optional<ConfigurationApplication> findByIdAndWorkspaceId(UUID id, UUID workspaceId);

    Optional<ConfigurationApplication> findByWorkspaceIdAndStatusIn(
            UUID workspaceId, Collection<String> statuses);

    boolean existsByWorkspaceIdAndReleaseIdAndStatus(
            UUID workspaceId, UUID releaseId, String status);

    Page<ConfigurationApplication> findByWorkspaceIdOrderBySubmittedAtDescIdDesc(
            UUID workspaceId, Pageable page);
}
