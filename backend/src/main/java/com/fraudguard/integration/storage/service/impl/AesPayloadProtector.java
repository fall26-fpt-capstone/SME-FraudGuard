package com.fraudguard.integration.storage.service.impl;

import com.fraudguard.integration.storage.service.PayloadProtector;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;

import javax.crypto.*;
import javax.crypto.spec.*;

@Service
public class AesPayloadProtector implements PayloadProtector {
    private final byte[] key;
    private final byte[] identityKey;
    private final SecureRandom random = new SecureRandom();

    public AesPayloadProtector(
            @Value("${data.encryption-key:}") String encoded,
            @Value("${data.identity-key:}") String encodedIdentity) {
        try {
            identityKey =
                    encodedIdentity.isBlank() ? null : Base64.getDecoder().decode(encodedIdentity);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("DATA_IDENTITY_KEY must be Base64");
        }
        if (identityKey != null && identityKey.length != 32)
            throw new IllegalArgumentException("DATA_IDENTITY_KEY must contain 32 random bytes");
        if (encoded.isBlank()) {
            key = null;
            return;
        }
        try {
            key = Base64.getDecoder().decode(encoded);
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("DATA_ENCRYPTION_KEY must be Base64");
        }
        if (key.length != 32)
            throw new IllegalArgumentException("DATA_ENCRYPTION_KEY must contain 32 random bytes");
    }

    public String identity(String context, String value) {
        if (identityKey == null)
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE, "Transaction identity key is not configured");
        try {
            var mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(identityKey, "HmacSHA256"));
            return HexFormat.of()
                    .formatHex(
                            mac.doFinal(
                                    (context + "\u0000" + value).getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Transaction identity could not be protected");
        }
    }

    public String encrypt(String context, String plaintext) {
        enabled();
        byte[] nonce = new byte[12];
        random.nextBytes(nonce);
        try {
            var cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(
                    Cipher.ENCRYPT_MODE,
                    new SecretKeySpec(key, "AES"),
                    new GCMParameterSpec(128, nonce));
            cipher.updateAAD(context.getBytes(StandardCharsets.UTF_8));
            return "v1."
                    + Base64.getEncoder().encodeToString(nonce)
                    + "."
                    + Base64.getEncoder()
                            .encodeToString(
                                    cipher.doFinal(plaintext.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Protected payload could not be encrypted");
        }
    }

    public String decrypt(String context, String ciphertext) {
        enabled();
        try {
            String[] parts = ciphertext.split("\\.", -1);
            if (parts.length != 3 || !parts[0].equals("v1")) throw new GeneralSecurityException();
            byte[] nonce = Base64.getDecoder().decode(parts[1]);
            if (nonce.length != 12) throw new GeneralSecurityException();
            var cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(
                    Cipher.DECRYPT_MODE,
                    new SecretKeySpec(key, "AES"),
                    new GCMParameterSpec(128, nonce));
            cipher.updateAAD(context.getBytes(StandardCharsets.UTF_8));
            return new String(
                    cipher.doFinal(Base64.getDecoder().decode(parts[2])), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            throw new IllegalStateException("Protected payload authentication failed");
        }
    }

    private void enabled() {
        if (key == null)
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE, "Protected storage key is not configured");
    }
}
