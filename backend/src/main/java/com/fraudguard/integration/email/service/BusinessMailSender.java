package com.fraudguard.integration.email.service;

public interface BusinessMailSender {
    void send(String recipient, String kind, java.util.UUID notificationId);
}
