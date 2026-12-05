package com.fraudguard.ingestion.service.impl;

import com.fasterxml.jackson.core.*;
import com.fasterxml.jackson.databind.*;
import com.fraudguard.ingestion.dto.response.WebhookReceipt;
import com.fraudguard.ingestion.repository.WebhookReceiptRepository;
import com.fraudguard.ingestion.service.WooCommerceWebhookService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.util.*;

public class WooCommerceWebhookServiceImpl implements WooCommerceWebhookService {
    private final UUID connection;
    private final byte[] secret;
    private final String source;
    private final WebhookReceiptRepository receipts;
    private final ObjectMapper json = new ObjectMapper(JsonFactory.builder()
            .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
            .streamReadConstraints(StreamReadConstraints.builder().maxNestingDepth(20).maxNumberLength(100).build())
            .build()).enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

    public WooCommerceWebhookServiceImpl(WebhookReceiptRepository receipts,
            @Value("${sandbox.woocommerce.connection-id}") UUID connection,
            @Value("${sandbox.woocommerce.secret}") String secret,
            @Value("${sandbox.woocommerce.source}") String source) {
        if (secret.length() < 32 || source.isBlank()) throw new IllegalArgumentException("Configure a random webhook secret (32+ characters) and source");
        this.receipts = receipts; this.connection = connection;
        this.secret = secret.getBytes(StandardCharsets.UTF_8); this.source = source;
    }

    @Override @Transactional
    public WebhookReceipt receive(UUID connection, byte[] body, String signature, String source, String topic) {
        checkConnection(connection);
        // WooCommerce signs the exact body, not its delivery ID or routing headers.
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            if (signature == null || !MessageDigest.isEqual(mac.doFinal(body), Base64.getDecoder().decode(signature)))
                throw error(HttpStatus.UNAUTHORIZED, "Invalid webhook signature");
        } catch (IllegalArgumentException e) {
            throw error(HttpStatus.UNAUTHORIZED, "Invalid webhook signature");
        } catch (GeneralSecurityException e) { throw new IllegalStateException("Webhook cryptography unavailable", e); }
        if (!this.source.equals(source) || !"order.created".equals(topic))
            throw error(HttpStatus.BAD_REQUEST, "Expected the configured source and order.created topic");
        JsonNode order;
        try { order = json.readTree(body); }
        catch (Exception e) { throw error(HttpStatus.BAD_REQUEST, "Invalid order JSON"); }
        if (order == null || !order.isObject() || !order.path("id").isIntegralNumber()
                || !order.path("id").canConvertToLong() || order.path("id").longValue() <= 0)
            throw error(HttpStatus.BAD_REQUEST, "Expected a positive WooCommerce order ID");
        try {
            String digest = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(body));
            int inserted = receipts.insertIfAbsent(UUID.randomUUID(), connection, digest, order.path("id").longValue());
            var stored = receipts.findByConnectionIdAndPayloadSha256(connection, digest).orElseThrow();
            return new WebhookReceipt(stored.getId(), "RECEIVED_FOR_TESTING", stored.getSourceOrderId(),
                    stored.getReceivedAt(), inserted == 0);
        } catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }

    @Override public void ping(UUID connection, byte[] body) {
        checkConnection(connection);
        // Native setup pings are unsigned. They prove reachability only and never create receipts.
        if (!new String(body, StandardCharsets.US_ASCII).matches("webhook_id=[1-9][0-9]{0,18}"))
            throw error(HttpStatus.BAD_REQUEST, "Invalid setup ping");
    }

    private void checkConnection(UUID value) {
        if (!connection.equals(value)) throw error(HttpStatus.NOT_FOUND, "Unknown sandbox connection");
    }
    private ResponseStatusException error(HttpStatus status, String message) { return new ResponseStatusException(status, message); }
}
