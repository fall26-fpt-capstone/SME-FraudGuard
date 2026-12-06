package com.fraudguard.notification.service.impl;

import com.fraudguard.auth.service.*;
import com.fraudguard.integration.email.service.BusinessMailSender;
import com.fraudguard.notification.dto.response.EmailDeliveryResponse;
import com.fraudguard.notification.entity.EmailDelivery;
import com.fraudguard.notification.repository.*;
import com.fraudguard.notification.service.EmailDeliveryService;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.*;

@Service
@Transactional
public class EmailDeliveryServiceImpl implements EmailDeliveryService {
    private final EmailDeliveryRepository deliveries;
    private final UserNotificationRepository notifications;
    private final AccountProvisioningService accounts;
    private final AuthService auth;
    private final BusinessMailSender mail;
    private final Clock clock;

    public EmailDeliveryServiceImpl(
            EmailDeliveryRepository deliveries,
            UserNotificationRepository notifications,
            AccountProvisioningService accounts,
            AuthService auth,
            BusinessMailSender mail,
            Clock clock) {
        this.deliveries = deliveries;
        this.notifications = notifications;
        this.accounts = accounts;
        this.auth = auth;
        this.mail = mail;
        this.clock = clock;
    }

    public List<UUID> due() {
        return deliveries.due(
                clock.instant(), org.springframework.data.domain.PageRequest.of(0, 20));
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void dispatch(UUID id) {
        var d = deliveries.forUpdate(id).orElse(null);
        if (d == null
                || !Set.of("PENDING", "RETRY").contains(d.getStatus())
                || d.getNextAttemptAt().isAfter(clock.instant())) return;
        // This transaction is independent of the committed business event. Only delivery is
        // retried.
        var account = accounts.get(d.getWorkspaceId(), d.getRecipientId());
        if (!account.enabled() || account.setupPending()) {
            d.cancel();
            return;
        }
        var notification = notifications.findById(id).orElseThrow();
        try {
            mail.send(account.contactEmail(), notification.getKind(), id);
            d.sent(clock.instant());
        } catch (RuntimeException ex) {
            d.failed(clock.instant());
        }
    }

    public EmailDeliveryResponse status(UUID actor, UUID session, UUID id) {
        return view(owned(actor, session, id));
    }

    public EmailDeliveryResponse retry(UUID actor, UUID session, UUID id, long version) {
        var d = owned(actor, session, id);
        if (d.getVersion() != version)
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Delivery changed; reload");
        if (!d.getStatus().equals("FAILED"))
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT, "Only failed deliveries may be retried");
        d.retry(clock.instant());
        deliveries.flush();
        return view(d);
    }

    private EmailDelivery owned(UUID actor, UUID session, UUID id) {
        var a = auth.resolveSession(actor, session);
        if (a.mustChangePassword())
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Complete password setup first");
        return deliveries
                .forUpdate(id)
                .filter(
                        d ->
                                actor.equals(d.getRecipientId())
                                        && Objects.equals(a.workspaceId(), d.getWorkspaceId()))
                .orElseThrow(
                        () ->
                                new ResponseStatusException(
                                        HttpStatus.NOT_FOUND, "Email delivery not found"));
    }

    private EmailDeliveryResponse view(EmailDelivery d) {
        return new EmailDeliveryResponse(
                d.getId(),
                d.getVersion(),
                d.getStatus(),
                d.getAttempts(),
                d.getNextAttemptAt(),
                d.getSubmittedAt(),
                d.getFailureCode());
    }
}
