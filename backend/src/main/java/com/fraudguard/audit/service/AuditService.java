package com.fraudguard.audit.service;

import com.fraudguard.audit.dto.response.AuditResponses.Events;

import java.util.UUID;

public interface AuditService {
    void record(UUID workspace, UUID actor, String action, UUID objectId);

    Events list(UUID actor, UUID session, int page, int size);
}
