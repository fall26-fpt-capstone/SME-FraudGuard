package com.fraudguard.workspace.dto.response;

import io.swagger.v3.oas.annotations.media.Schema;

@Schema(description = "Advisory name check only; does not reserve a key, create an enterprise or configure DNS")
public record SubdomainResponse(
        @Schema(example = "htcangiang") String workspaceKey,
        @Schema(description = "Proposed hostname; null for invalid format. Not proof of DNS readiness", example = "htcangiang.fraudguard.top")
        String hostname,
        boolean available,
        Status status) {
    public enum Status { AVAILABLE, TAKEN, RESERVED, INVALID_FORMAT }
}
