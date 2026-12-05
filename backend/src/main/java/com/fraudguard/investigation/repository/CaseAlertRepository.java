package com.fraudguard.investigation.repository;

import com.fraudguard.investigation.entity.CaseAlert;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface CaseAlertRepository extends JpaRepository<CaseAlert, UUID> {
    List<CaseAlert> findByCaseId(UUID caseId);

    boolean existsByAlertId(UUID alertId);
}
