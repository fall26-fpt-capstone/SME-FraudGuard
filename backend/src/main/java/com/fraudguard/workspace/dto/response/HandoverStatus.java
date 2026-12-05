package com.fraudguard.workspace.dto.response;

import java.time.Instant;
import java.util.UUID;

public record HandoverStatus(UUID workspaceId, long version, String stage, Long draftVersion, Long specificationVersion,
                             UUID releaseId, UUID readyBy, Instant readyAt, UUID approvedBy, Instant approvedAt,
                             UUID activatedBy, Instant activatedAt, String comment) { }
