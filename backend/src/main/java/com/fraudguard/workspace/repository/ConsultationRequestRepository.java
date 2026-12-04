package com.fraudguard.workspace.repository;

import com.fraudguard.workspace.dto.response.ConsultationStatus;
import com.fraudguard.workspace.entity.ConsultationRequest;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;
import java.util.UUID;

public interface ConsultationRequestRepository extends JpaRepository<ConsultationRequest, UUID> {
    @Query("select r from ConsultationRequest r where (:status is null or r.status = :status)")
    Page<ConsultationRequest> search(ConsultationStatus status, Pageable pageable);
}
