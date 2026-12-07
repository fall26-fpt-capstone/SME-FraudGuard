package com.fraudguard.auth.config;

import com.fraudguard.auth.service.PasswordRecoveryService;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.*;

@Configuration
@EnableScheduling
@ConditionalOnProperty(name = "email.reset-dispatch-enabled", havingValue = "true")
public class PasswordRecoveryScheduler {
    private final PasswordRecoveryService service;

    public PasswordRecoveryScheduler(PasswordRecoveryService service) {
        this.service = service;
    }

    @Scheduled(fixedDelayString = "${email.reset-dispatch-delay-ms:10000}")
    public void dispatch() {
        for (var id : service.due()) {
            try {
                service.dispatch(id);
            } catch (RuntimeException ex) {
                org.slf4j.LoggerFactory.getLogger(PasswordRecoveryScheduler.class)
                        .warn("One recovery delivery failed; retained for a later attempt");
            }
        }
    }
}
