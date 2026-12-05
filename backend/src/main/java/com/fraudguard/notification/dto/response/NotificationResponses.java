package com.fraudguard.notification.dto.response;

import java.time.Instant;
import java.util.*;

public final class NotificationResponses {
    private NotificationResponses() {}

    public record Notification(
            UUID id, String kind, UUID referenceId, Instant createdAt, Instant readAt) {}

    public record Notifications(
            List<Notification> items, int page, int size, long totalElements, int totalPages) {}
}
