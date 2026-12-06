package com.fraudguard.reporting.dto.response;

import java.time.Instant;
import java.util.Map;

public record PlatformOperations(
        Instant observedAt,
        Instant from,
        Instant to,
        String database,
        String ai,
        String emailDispatcher,
        Map<String, Long> counts,
        Map<String, String> coverage,
        java.util.List<com.fraudguard.common.dto.OperationalFailure> recentFailures,
        Instant telemetryStartedAt) {}
