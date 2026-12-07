package com.fraudguard.integration.email.service.impl;

import com.fraudguard.integration.email.service.PasswordResetMailSender;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

@Service
@ConditionalOnProperty(name = "email.enabled", havingValue = "false", matchIfMissing = true)
public class UnavailablePasswordResetMailSender implements PasswordResetMailSender {
    public void resetLink(String recipient, String loginName, String token) {
        throw new IllegalStateException("Recovery email is disabled");
    }

    public void changed(String recipient, String loginName) {
        throw new IllegalStateException("Recovery email is disabled");
    }
}
