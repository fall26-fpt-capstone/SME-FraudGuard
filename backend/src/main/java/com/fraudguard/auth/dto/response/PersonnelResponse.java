package com.fraudguard.auth.dto.response;

import java.time.Instant;
import java.util.UUID;

public record PersonnelResponse(
        UUID id,
        UUID workspaceId,
        String loginName,
        String displayName,
        String contactEmail,
        Role role,
        boolean enabled,
        boolean setupPending,
        String deliveryStatus,
        Instant setupExpiresAt,
        long version,
        Instant deletedAt) {}
