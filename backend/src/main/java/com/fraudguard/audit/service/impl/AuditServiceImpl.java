package com.fraudguard.audit.service.impl;

import com.fraudguard.audit.dto.response.AuditResponses.*;
import com.fraudguard.audit.entity.AuditEvent;
import com.fraudguard.audit.repository.AuditEventRepository;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.service.AuthService;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.UUID;

@Service
@Transactional
public class AuditServiceImpl implements AuditService {
    private final AuthService auth;
    private final AuditEventRepository events;
    private final Clock clock;

    public AuditServiceImpl(AuthService auth, AuditEventRepository events, Clock clock) {
        this.auth = auth;
        this.events = events;
        this.clock = clock;
    }

    public void record(UUID workspace, UUID actor, String action, UUID objectId) {
        if (action == null || !action.matches("[A-Z_]{1,40}"))
            throw new IllegalArgumentException("Invalid audit action");
        events.save(new AuditEvent(workspace, actor, action, objectId, clock.instant()));
    }

    public Events list(UUID actor, UUID session, int page, int size) {
        var a = auth.resolveSession(actor, session);
        if (a.mustChangePassword() || a.role() != Role.SME_ADMIN || a.workspaceId() == null)
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Own-enterprise SME Admin audit access required");
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        var result =
                events.findByWorkspaceIdOrderByOccurredAtDescIdDesc(
                        a.workspaceId(), PageRequest.of(page, size));
        return new Events(
                result.getContent().stream()
                        .map(
                                e ->
                                        new Event(
                                                e.getId(),
                                                e.getActorId(),
                                                e.getAction(),
                                                e.getObjectId(),
                                                e.getOccurredAt()))
                        .toList(),
                page,
                size,
                result.getTotalElements(),
                result.getTotalPages());
    }
}
