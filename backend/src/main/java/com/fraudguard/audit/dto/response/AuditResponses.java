package com.fraudguard.audit.dto.response;

import java.time.Instant;
import java.util.*;

public final class AuditResponses {
    private AuditResponses() {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "EnterpriseAuditEvent")
    public record Event(UUID id, UUID actorId, String action, UUID objectId, Instant occurredAt) {}

    public record Events(
            List<Event> items, int page, int size, long totalElements, int totalPages) {}
}
