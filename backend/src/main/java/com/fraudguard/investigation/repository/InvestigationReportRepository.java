package com.fraudguard.investigation.repository;

import com.fraudguard.investigation.entity.InvestigationReport;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface InvestigationReportRepository extends JpaRepository<InvestigationReport, UUID> {
    List<InvestigationReport> findByCaseIdOrderByNumberDesc(UUID caseId);

    Optional<InvestigationReport> findByIdAndCaseId(UUID id, UUID caseId);
}
