package com.fraudguard.notification.service;

import com.fraudguard.notification.dto.response.NotificationResponses.*;

import java.util.UUID;

public interface NotificationService {
    void publish(UUID workspace, UUID recipient, String kind, UUID referenceId);

    Notifications list(UUID actor, UUID session, int page, int size);

    Notification read(UUID actor, UUID session, UUID id);
}
