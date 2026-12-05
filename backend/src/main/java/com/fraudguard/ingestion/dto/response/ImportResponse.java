package com.fraudguard.ingestion.dto.response;

import com.fraudguard.ingestion.dto.response.IngestionResponses.ImportRow;

import java.time.Instant;
import java.util.*;

public record ImportResponse(
        UUID id,
        UUID releaseId,
        String status,
        int total,
        int accepted,
        int duplicates,
        int errors,
        List<ImportRow> rows,
        Instant createdAt,
        Instant completedAt) {}
