package com.fraudguard.integration.email.service.impl;

import com.fraudguard.integration.email.service.SetupMailSender;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
@ConditionalOnProperty(name = "email.enabled", havingValue = "false", matchIfMissing = true)
public class UnavailableSetupMailSender implements SetupMailSender {
    public void send(String recipient, String loginName, String token) {
        throw new ResponseStatusException(
                HttpStatus.SERVICE_UNAVAILABLE,
                "Email provider is not configured; setup delivery remains pending");
    }
}
