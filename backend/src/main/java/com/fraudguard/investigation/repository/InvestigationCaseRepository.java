package com.fraudguard.investigation.repository;

import com.fraudguard.investigation.entity.InvestigationCase;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;

import java.util.*;

public interface InvestigationCaseRepository extends JpaRepository<InvestigationCase, UUID> {
    @Query(
            "select c from InvestigationCase c where c.workspaceId=:workspace and (:allCases=true"
                    + " or c.assignedTo=:actor)")
    Page<InvestigationCase> visible(UUID workspace, UUID actor, boolean allCases, Pageable page);

    Optional<InvestigationCase> findByIdAndWorkspaceId(UUID id, UUID workspaceId);

    boolean existsByWorkspaceIdAndAssignedToAndStatusNot(
            UUID workspaceId, UUID assignedTo, String status);

    long countByWorkspaceIdAndStatus(UUID workspaceId, String status);

    @org.springframework.data.jpa.repository.Query(
            "select count(x) from InvestigationCase x where x.workspaceId=:workspace and"
                + " x.createdAt>=:from and x.createdAt<:to")
    long countPeriod(UUID workspace, java.time.Instant from, java.time.Instant to);

    @org.springframework.data.jpa.repository.Query(
            "select count(x) from InvestigationCase x where x.workspaceId=:workspace and"
                + " x.createdAt>=:from and x.createdAt<:to and x.status='CLOSED'")
    long countClosedPeriod(UUID workspace, java.time.Instant from, java.time.Instant to);
}
