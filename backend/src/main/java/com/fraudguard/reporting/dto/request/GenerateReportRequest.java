package com.fraudguard.reporting.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;

import jakarta.validation.constraints.NotNull;

import java.time.Instant;

public record GenerateReportRequest(
        @NotNull Instant from, @NotNull Instant to, @NotNull Category category) {
    public enum Category {
        DETECTION,
        INVESTIGATION,
        ALL
    }

    @JsonAnySetter
    public void unknown(String name, Object value) {
        throw new IllegalArgumentException("Unknown report property");
    }
}
