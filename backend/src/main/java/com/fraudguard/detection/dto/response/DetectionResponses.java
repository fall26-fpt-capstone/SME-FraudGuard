package com.fraudguard.detection.dto.response;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.Instant;
import java.util.*;

public final class DetectionResponses {
    private DetectionResponses() {}

    public record ConditionEvidence(
            String field, String operator, JsonNode expected, boolean matched) {}

    public record RuleEvidence(
            String id, String name, String description, List<ConditionEvidence> conditions) {}

    public record Attempt(
            UUID id,
            UUID transactionId,
            UUID releaseId,
            String source,
            String outcome,
            String evaluatorVersion,
            String modelVersion,
            List<RuleEvidence> rules,
            Instant createdAt) {}

    public record Alert(
            UUID id,
            UUID transactionId,
            UUID attemptId,
            String source,
            List<RuleEvidence> rules,
            Instant createdAt,
            long version,
            boolean flagged) {}

    public record ReviewEvent(
            UUID id, UUID actorId, long version, boolean flagged, Instant occurredAt) {}

    public record ReviewHistory(
            List<ReviewEvent> items, int page, int size, long totalElements, int totalPages) {}

    public record Alerts(
            List<Alert> items, int page, int size, long totalElements, int totalPages) {}
}
