package com.fraudguard.notification.config;

import com.fraudguard.notification.service.EmailDeliveryService;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.*;

@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "email.business-dispatch-enabled", havingValue = "true")
public class EmailDispatchScheduler {
    private final EmailDeliveryService service;

    public EmailDispatchScheduler(EmailDeliveryService service) {
        this.service = service;
    }

    @Scheduled(fixedDelayString = "${email.dispatch-delay-ms:30000}")
    public void dispatch() {
        for (var id : service.due()) {
            try {
                service.dispatch(id);
            } catch (RuntimeException ex) {
                org.slf4j.LoggerFactory.getLogger(EmailDispatchScheduler.class)
                        .warn("One business email dispatch failed; retained for a later attempt");
            }
        }
    }
}
