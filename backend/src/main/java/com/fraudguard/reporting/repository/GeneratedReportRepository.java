package com.fraudguard.reporting.repository;

import com.fraudguard.reporting.entity.GeneratedReport;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface GeneratedReportRepository extends JpaRepository<GeneratedReport, UUID> {
    Optional<GeneratedReport> findByIdAndWorkspaceId(UUID id, UUID workspaceId);
}
