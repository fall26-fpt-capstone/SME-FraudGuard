package com.fraudguard.workspace.dto.response;

import java.time.Instant;
import java.util.UUID;

public record PlanWorkspace(UUID workspaceId, Instant activatedAt, UUID acceptedReleaseId) { }
