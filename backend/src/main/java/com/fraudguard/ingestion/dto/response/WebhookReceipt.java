package com.fraudguard.ingestion.dto.response;

import java.time.Instant;
import java.util.UUID;

public record WebhookReceipt(UUID id, String status, long sourceOrderId, Instant receivedAt, boolean duplicate) {}
