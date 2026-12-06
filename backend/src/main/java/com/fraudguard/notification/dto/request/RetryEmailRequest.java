package com.fraudguard.notification.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;

import jakarta.validation.constraints.*;

public record RetryEmailRequest(@NotNull @PositiveOrZero Long version) {
    @JsonAnySetter
    public void unknown(String key, Object value) {
        throw new IllegalArgumentException("Unknown retry property");
    }
}
