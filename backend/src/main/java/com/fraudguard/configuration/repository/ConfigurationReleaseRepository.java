package com.fraudguard.configuration.repository;
import com.fraudguard.configuration.entity.ConfigurationRelease;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.*;
import java.util.*;
public interface ConfigurationReleaseRepository extends JpaRepository<ConfigurationRelease,UUID> {
    Optional<ConfigurationRelease> findByIdAndWorkspaceId(UUID id, UUID workspaceId);
    Optional<ConfigurationRelease> findByWorkspaceIdAndDraftVersion(UUID workspaceId, long draftVersion);
    Page<ConfigurationRelease> findByWorkspaceIdOrderByNumberDesc(UUID workspaceId, Pageable pageable);
    Optional<ConfigurationRelease> findFirstByWorkspaceIdOrderByNumberDesc(UUID workspaceId);
}
