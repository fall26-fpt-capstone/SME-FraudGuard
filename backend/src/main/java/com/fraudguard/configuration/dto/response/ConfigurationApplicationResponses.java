package com.fraudguard.configuration.dto.response;

import java.time.Instant;
import java.util.*;

public final class ConfigurationApplicationResponses {
    private ConfigurationApplicationResponses() {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ConfigurationApplicationResponse")
    public record Application(
            UUID id,
            UUID workspaceId,
            long version,
            UUID baseReleaseId,
            UUID releaseId,
            String status,
            String confirmationReference,
            UUID submittedBy,
            Instant submittedAt,
            UUID reviewedBy,
            Instant reviewedAt,
            UUID appliedBy,
            Instant appliedAt,
            String blockingReason) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ConfigurationApplicationsResponse")
    public record Applications(
            List<Application> items, int page, int size, long totalElements, int totalPages) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ConfigurationOperationResponse")
    public record Operation(
            UUID workspaceId,
            UUID activeReleaseId,
            long releaseNumber,
            Instant activatedAt,
            Instant appliedAt,
            UUID lastApplicationId) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ConfigurationEventResponse")
    public record Event(
            UUID id, UUID actorId, String action, long version, String note, Instant occurredAt) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ConfigurationHistoryResponse")
    public record History(
            List<Event> items, int page, int size, long totalElements, int totalPages) {}
}
