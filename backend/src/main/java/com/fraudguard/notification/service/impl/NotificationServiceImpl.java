package com.fraudguard.notification.service.impl;

import com.fraudguard.auth.service.*;
import com.fraudguard.notification.dto.response.NotificationResponses.*;
import com.fraudguard.notification.entity.EmailDelivery;
import com.fraudguard.notification.entity.UserNotification;
import com.fraudguard.notification.repository.EmailDeliveryRepository;
import com.fraudguard.notification.repository.UserNotificationRepository;
import com.fraudguard.notification.service.NotificationService;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.UUID;

@Service
@Transactional
public class NotificationServiceImpl implements NotificationService {
    private final AuthService auth;
    private final AccountProvisioningService accounts;
    private final UserNotificationRepository notifications;
    private final Clock clock;
    private final EmailDeliveryRepository deliveries;

    public NotificationServiceImpl(
            AuthService auth,
            AccountProvisioningService accounts,
            UserNotificationRepository notifications,
            Clock clock,
            EmailDeliveryRepository deliveries) {
        this.auth = auth;
        this.accounts = accounts;
        this.notifications = notifications;
        this.clock = clock;
        this.deliveries = deliveries;
    }

    public void publish(UUID workspace, UUID recipient, String kind, UUID reference) {
        var account = accounts.get(workspace, recipient);
        if (!account.enabled()) return;
        if (kind == null || !kind.matches("[A-Z_]{1,40}"))
            throw new IllegalArgumentException("Invalid notification kind");
        var item =
                notifications.save(
                        new UserNotification(
                                workspace, recipient, kind, reference, clock.instant()));
        deliveries.save(
                new EmailDelivery(
                        item.getId(), workspace, recipient, clock.instant()));
    }

    public Notifications list(UUID actor, UUID session, int page, int size) {
        ready(actor, session);
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        var result =
                notifications.findByRecipientIdOrderByCreatedAtDescIdDesc(
                        actor, PageRequest.of(page, size));
        return new Notifications(
                result.getContent().stream().map(this::view).toList(),
                page,
                size,
                result.getTotalElements(),
                result.getTotalPages());
    }

    public Notification read(UUID actor, UUID session, UUID id) {
        ready(actor, session);
        var item =
                notifications
                        .forUpdate(id, actor)
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "Notification not found"));
        item.read(clock.instant().truncatedTo(java.time.temporal.ChronoUnit.MICROS));
        return view(item);
    }

    private void ready(UUID actor, UUID session) {
        if (auth.resolveSession(actor, session).mustChangePassword())
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Complete password setup first");
    }

    private Notification view(UserNotification n) {
        return new Notification(
                n.getId(), n.getKind(), n.getReferenceId(), n.getCreatedAt(), n.getReadAt());
    }
}
