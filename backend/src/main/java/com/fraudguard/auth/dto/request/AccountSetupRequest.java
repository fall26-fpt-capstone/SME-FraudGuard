package com.fraudguard.auth.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;

import jakarta.validation.constraints.*;

public record AccountSetupRequest(
        @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{43}") String token,
        @NotBlank @Size(min = 12, max = 72) String password,
        @NotBlank @Size(max = 72) String confirmation) {
    @JsonAnySetter
    public void unknown(String name, Object value) {
        throw new IllegalArgumentException("Unknown setup property");
    }

    @Override
    public String toString() {
        return "AccountSetupRequest[REDACTED]";
    }
}
