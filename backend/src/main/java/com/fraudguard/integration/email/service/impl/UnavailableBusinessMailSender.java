package com.fraudguard.integration.email.service.impl;

import com.fraudguard.integration.email.service.BusinessMailSender;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

@Service
@ConditionalOnProperty(name = "email.enabled", havingValue = "false", matchIfMissing = true)
public class UnavailableBusinessMailSender implements BusinessMailSender {
    public void send(String recipient, String kind, java.util.UUID id) {
        throw new IllegalStateException("Business email is disabled");
    }
}
