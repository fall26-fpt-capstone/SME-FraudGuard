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
}
