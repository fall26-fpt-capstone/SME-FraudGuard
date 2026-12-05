package com.fraudguard.ingestion.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.databind.JsonNode;

import jakarta.validation.constraints.*;

import java.time.Instant;
import java.util.Set;

public final class IngestionRequests {
    private IngestionRequests() {}

    public interface Input {
        @JsonAnySetter
        default void unknown(String name, Object value) {
            throw new IllegalArgumentException("Unknown ingestion property");
        }
    }

    public record Submit(
            @NotBlank @Size(max = 128) String transactionId,
            @NotNull Instant occurredAt,
            @NotNull JsonNode payload)
            implements Input {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "CreateIngestionKeyRequest")
    public record Key(@NotBlank @Size(max = 120) String label) implements Input {}

    public record Csv(
            @NotBlank @Size(max = 262144) String csv,
            @NotBlank @Size(max = 100) String idColumn,
            @NotBlank @Size(max = 100) String timeColumn)
            implements Input {}

    public record Reveal(
            @NotNull @Size(min = 1, max = 100)
                    Set<@Pattern(regexp = "[A-Za-z_][A-Za-z0-9_]{0,63}") String> fields)
            implements Input {}
}
