package com.fraudguard.workspace.dto.response;

import java.time.Instant;
import java.util.UUID;

public record DocumentResponse(
        UUID id, String fileName, long byteSize, UUID uploadedBy, Instant uploadedAt) {}
