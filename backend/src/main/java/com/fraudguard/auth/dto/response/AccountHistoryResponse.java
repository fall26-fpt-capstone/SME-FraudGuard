package com.fraudguard.auth.dto.response;

import java.time.Instant;
import java.util.UUID;

public record AccountHistoryResponse(
        UUID id,
        UUID actorId,
        String action,
        String confirmationReference,
        String requester,
        Role role,
        boolean enabled,
        long accountVersion,
        Instant occurredAt) {}
