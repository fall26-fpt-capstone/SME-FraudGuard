package com.fraudguard.auth.dto.response;

import io.swagger.v3.oas.annotations.media.Schema;

public record AccountSetupResponse(
        @Schema(description = "Server-held enterprise subdomain label; null for platform accounts", example = "miumartdemo")
        String workspaceKey,
        @Schema(description = "Login path on the configured enterprise or platform portal", example = "/login")
        String loginPath) {
}
