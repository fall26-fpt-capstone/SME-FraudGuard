package com.fraudguard.workspace.dto.response;

import java.time.Instant;
import java.util.UUID;

public record ConsultationResponse(UUID id, String enterpriseName, String contactName, String contactEmail,
        String contactPhone, String website, String message, ConsultationStatus status, long version,
        Instant createdAt, Instant updatedAt, Instant consultedAt, UUID consultedBy) { }
