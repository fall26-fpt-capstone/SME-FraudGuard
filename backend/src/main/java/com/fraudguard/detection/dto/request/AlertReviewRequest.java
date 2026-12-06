package com.fraudguard.detection.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;

import jakarta.validation.constraints.*;

public record AlertReviewRequest(@NotNull @PositiveOrZero Long version, @NotNull Boolean flagged) {
    @JsonAnySetter
    public void unknown(String name, Object value) {
        throw new IllegalArgumentException("Unknown review property");
    }
}
