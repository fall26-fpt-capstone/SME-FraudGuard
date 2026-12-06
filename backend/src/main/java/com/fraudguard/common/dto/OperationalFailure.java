package com.fraudguard.common.dto;

import java.time.Instant;
import java.util.UUID;

public record OperationalFailure(UUID reference, Instant occurredAt, String category, int status) {}
