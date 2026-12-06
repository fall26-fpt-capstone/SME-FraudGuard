package com.fraudguard.detection.dto.response;

import java.time.Instant;
import java.util.UUID;

public record AiConnectionResponse(boolean enabled, boolean configured, boolean available,
        String state, String modelVersion, long version, Instant updatedAt, UUID updatedBy) {}
