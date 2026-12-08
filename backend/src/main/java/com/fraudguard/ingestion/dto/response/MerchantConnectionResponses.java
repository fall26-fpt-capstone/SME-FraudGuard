package com.fraudguard.ingestion.dto.response;
import java.time.Instant;
import java.util.*;
public final class MerchantConnectionResponses {
    private MerchantConnectionResponses() {}
    @io.swagger.v3.oas.annotations.media.Schema(name="MerchantConnectionResponse")
    public record Connection(UUID id, UUID workspaceId, String label, String sourceUrl, String webhookUrl,
            long version, boolean enabled, String state, UUID createdBy, Instant createdAt, Instant updatedAt,
            Instant lastPingAt, Instant verifiedAt, Instant lastReceivedAt, String lastOutcome) {}
    @io.swagger.v3.oas.annotations.media.Schema(name="MerchantConnectionIssuedSecret")
    public record Issued(Connection connection, String secret) {}
}
