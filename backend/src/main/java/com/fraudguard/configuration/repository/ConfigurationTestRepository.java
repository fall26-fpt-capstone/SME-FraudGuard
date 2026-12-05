package com.fraudguard.configuration.repository;
import com.fraudguard.configuration.entity.ConfigurationTest;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.*;
import org.springframework.data.domain.*;
public interface ConfigurationTestRepository extends JpaRepository<ConfigurationTest,UUID> {
    Optional<ConfigurationTest> findByIdAndWorkspaceId(UUID id, UUID workspaceId);
    Page<ConfigurationTest> findByWorkspaceIdOrderByCreatedAtDescIdDesc(UUID workspaceId, Pageable pageable);
}
