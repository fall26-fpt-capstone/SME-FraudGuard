package com.fraudguard.investigation.repository;

import com.fraudguard.investigation.entity.InvestigationEvent;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface InvestigationEventRepository extends JpaRepository<InvestigationEvent, UUID> {
    List<InvestigationEvent> findByCaseIdOrderByOccurredAtAscIdAsc(UUID caseId);
}
