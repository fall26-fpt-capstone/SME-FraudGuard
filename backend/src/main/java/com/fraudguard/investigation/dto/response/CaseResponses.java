package com.fraudguard.investigation.dto.response;

import com.fraudguard.investigation.dto.request.CaseRequests.Conclusion;

import java.time.Instant;
import java.util.*;

public final class CaseResponses {
    private CaseResponses() {}

    public record Investigator(UUID id, String displayName) {}

    public record Case(
            UUID id,
            long version,
            String title,
            String description,
            String status,
            UUID createdBy,
            UUID assignedTo,
            Conclusion conclusion,
            List<UUID> alertIds,
            Instant createdAt,
            Instant updatedAt) {}

    public record Cases(List<Case> items, int page, int size, long totalElements, int totalPages) {}

    public record Attachment(String fileName, long byteSize) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "InvestigationReportResponse")
    public record Report(
            UUID id,
            long number,
            UUID submittedBy,
            String findings,
            Conclusion proposedConclusion,
            Instant submittedAt,
            Attachment attachment) {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "CaseHistoryEvent")
    public record Event(
            UUID id, UUID actor, String action, long version, String note, Instant occurredAt) {}
}
