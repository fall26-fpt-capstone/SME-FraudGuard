package com.fraudguard.workspace.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;

import jakarta.validation.constraints.*;

public record CreateWorkspaceRequest(
        @NotBlank @Size(max = 255) String enterpriseName,
        @NotBlank @Pattern(regexp = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?") String workspaceKey,
        @NotBlank @Size(max = 120) String contactName,
        @NotBlank @Email @Size(max = 254) String contactEmail,
        @NotBlank @Pattern(regexp = "[+0-9() .-]{6,40}") String contactPhone,
        @NotBlank @Pattern(regexp = "[a-z0-9][a-z0-9._-]{0,39}") String adminUsername,
        @NotBlank @Size(max = 120) String adminName,
        @NotBlank @Email @Size(max = 254) String adminDeliveryEmail) {
    @JsonAnySetter
    public void unknown(String name, Object value) {
        throw new IllegalArgumentException("Unknown enterprise property");
    }
}
