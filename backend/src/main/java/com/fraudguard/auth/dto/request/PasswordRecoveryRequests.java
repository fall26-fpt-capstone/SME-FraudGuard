package com.fraudguard.auth.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;

import jakarta.validation.constraints.*;

public final class PasswordRecoveryRequests {
    private PasswordRecoveryRequests() {}

    public interface Input {
        @JsonAnySetter
        default void unknown(String key, Object value) {
            throw new IllegalArgumentException("Unknown recovery property");
        }
    }

    public record Forgot(
            @NotBlank @Size(max = 128) String loginName,
            @NotNull LoginRequest.Portal portal,
            @Size(max = 64) String workspaceKey)
            implements Input {
        @Override
        public String toString() {
            return "ForgotPasswordRequest[REDACTED]";
        }
    }

    public record Reset(
            @NotBlank @Pattern(regexp = "[A-Za-z0-9_-]{43}") String token,
            @NotBlank @Size(min = 12, max = 72) String password,
            @NotBlank @Size(max = 72) String confirmation)
            implements Input {
        @Override
        public String toString() {
            return "ResetPasswordRequest[REDACTED]";
        }
    }
}
