package com.fraudguard.ingestion.dto.response;

import com.fraudguard.detection.dto.response.DetectionResponses.Attempt;

import java.time.Instant;
import java.util.*;

public final class IngestionResponses {
    private IngestionResponses() {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "IngestionKeyMetadata")
    public record Key(UUID id, String label, Instant issuedAt, Instant revokedAt) {}

    public record IssuedKey(Key metadata, String apiKey) {
        @Override
        public String toString() {
            return "IssuedKey[REDACTED]";
        }
    }

    public record Receipt(UUID id, String status, boolean duplicate, Attempt detection) {}

    public record Transaction(
            UUID id,
            Instant occurredAt,
            Instant acceptedAt,
            String channel,
            UUID releaseId,
            Map<String, Object> values,
            List<Attempt> attempts) {}

    public record Transactions(
            List<Transaction> items, int page, int size, long totalElements, int totalPages) {}

    public record ImportRow(int row, String status, UUID transactionId, String error) {}
}
