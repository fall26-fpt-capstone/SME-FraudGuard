package com.fraudguard.integration.email.service;

/** Sends only to the account's explicitly supplied contact address; never logs credentials. */
public interface SetupMailSender {
    void send(String recipient, String loginName, String token);
}
