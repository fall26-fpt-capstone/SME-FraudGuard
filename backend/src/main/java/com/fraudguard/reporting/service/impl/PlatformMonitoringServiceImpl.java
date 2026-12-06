package com.fraudguard.reporting.service.impl;

import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.common.service.OperationalTelemetry;
import com.fraudguard.detection.service.DetectionService;
import com.fraudguard.ingestion.service.IngestionService;
import com.fraudguard.reporting.dto.response.PlatformOperations;
import com.fraudguard.reporting.service.PlatformMonitoringService;
import com.fraudguard.workspace.service.WorkspaceService;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.util.*;

@Service
@Transactional(
        readOnly = true,
        isolation = Isolation.REPEATABLE_READ)
public class PlatformMonitoringServiceImpl implements PlatformMonitoringService {
    private final AuthService auth;
    private final IngestionService ingestion;
    private final DetectionService detection;
    private final Clock clock;
    private final boolean emailEnabled, dispatchEnabled;
    private final WorkspaceService workspaces;
    private final OperationalTelemetry telemetry;

    public PlatformMonitoringServiceImpl(
            AuthService auth,
            IngestionService ingestion,
            DetectionService detection,
            Clock clock,
            @Value("${email.enabled:false}") boolean emailEnabled,
            @Value("${email.business-dispatch-enabled:false}") boolean dispatchEnabled,
            WorkspaceService workspaces,
            OperationalTelemetry telemetry) {
        this.auth = auth;
        this.ingestion = ingestion;
        this.detection = detection;
        this.clock = clock;
        this.emailEnabled = emailEnabled;
        this.dispatchEnabled = dispatchEnabled;
        this.workspaces = workspaces;
        this.telemetry = telemetry;
    }

    public PlatformOperations operations(UUID actor, UUID session, Instant from, Instant to) {
        var a = auth.resolveSession(actor, session);
        if (a.mustChangePassword() || a.role() != Role.PLATFORM_ADMIN)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Platform Admin required");
        if (from.isBefore(java.time.Instant.parse("0001-01-01T00:00:00Z"))
                || to.isAfter(java.time.Instant.parse("9999-12-31T23:59:59Z"))
                || !from.isBefore(to)
                || Duration.between(from, to).compareTo(Duration.ofDays(31)) > 0)
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Use a non-empty monitoring period of at most 31 days");
        Map<String, Long> counts = new TreeMap<>();
        counts.putAll(ingestion.operationalCounts(from, to));
        counts.putAll(detection.operationalCounts(from, to));
        counts.putAll(workspaces.operationalCounts());
        var failures = telemetry.failures(from, to);
        counts.put("recentHttpErrors", (long) failures.size());
        return new PlatformOperations(
                clock.instant(),
                from,
                to,
                "AVAILABLE",
                "UNKNOWN",
                !emailEnabled ? "DISABLED" : dispatchEnabled ? "CONFIGURED" : "PAUSED",
                counts,
                Map.of(
                        "database",
                        "Queries succeeded at observation time",
                        "ai",
                        "No live provider probe; fallback counts are historical evidence",
                        "errors",
                        "Retained import failures plus up to 1000 recent HTTP failures on this"
                            + " instance; resets on restart; database outages may prevent this"
                            + " endpoint",
                        "imports",
                        "Current status of imports created in [from,to)",
                        "detection",
                        "Committed attempts created in [from,to)",
                        "enterprises",
                        "Current activation and onboarding totals, independent of requested"
                            + " period"),
                failures,
                telemetry.startedAt());
    }
}
