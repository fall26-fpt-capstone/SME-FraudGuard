package com.fraudguard.notification.dto.response;

import java.time.Instant;
import java.util.UUID;

public record EmailDeliveryResponse(
        UUID notificationId,
        long version,
        String status,
        int attempts,
        Instant nextAttemptAt,
        Instant submittedAt,
        String failureCode) {}
