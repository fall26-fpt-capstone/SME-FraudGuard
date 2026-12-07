package com.fraudguard.integration.email.service;

public interface PasswordResetMailSender {
    void resetLink(String recipient, String loginName, String token);

    void changed(String recipient, String loginName);
}
