package com.fraudguard.integration.storage.service;

public interface PayloadProtector {
    String identity(String context, String value);

    String encrypt(String context, String plaintext);

    String decrypt(String context, String ciphertext);
}
