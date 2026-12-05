package com.fraudguard.audit.repository;

import com.fraudguard.audit.entity.AuditEvent;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface AuditEventRepository extends JpaRepository<AuditEvent, UUID> {
    Page<AuditEvent> findByWorkspaceIdOrderByOccurredAtDescIdDesc(UUID workspaceId, Pageable page);
}
