package com.fraudguard.ingestion.controller;

import com.fraudguard.ingestion.service.WooCommerceWebhookService;
import com.fraudguard.ingestion.dto.response.WebhookReceipt;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
import java.io.IOException;
import java.util.*;

@Tag(name = "Local WooCommerce webhook", description = "Transport testing only; no production ingestion or detection")
@RestController
@Profile("local & !prod & !production")
@ConditionalOnProperty(name = "sandbox.woocommerce.enabled", havingValue = "true")
@RequestMapping("/api/v1/sandbox/webhooks/woocommerce/{connectionId}")
public class WooCommerceWebhookController {
    private final WooCommerceWebhookService service;
    public WooCommerceWebhookController(WooCommerceWebhookService service) { this.service = service; }

    @PostMapping(consumes = MediaType.APPLICATION_JSON_VALUE)
    @Operation(summary = "Verify an order.created delivery and durably record a metadata-only test receipt")
    public ResponseEntity<WebhookReceipt> receive(@PathVariable UUID connectionId, HttpServletRequest request,
            @RequestHeader(value = "X-WC-Webhook-Signature", required = false) String signature,
            @RequestHeader(value = "X-WC-Webhook-Source", required = false) String source,
            @RequestHeader(value = "X-WC-Webhook-Topic", required = false) String topic) throws IOException {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.receive(connectionId, body(request), signature, source, topic));
    }

    @PostMapping(consumes = MediaType.APPLICATION_FORM_URLENCODED_VALUE)
    @Operation(summary = "Acknowledge an unsigned WooCommerce setup ping; does not authenticate the sender")
    public ResponseEntity<Map<String, String>> ping(@PathVariable UUID connectionId, HttpServletRequest request) throws IOException {
        service.ping(connectionId, body(request));
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(Map.of("status", "PING_ONLY"));
    }

    private byte[] body(HttpServletRequest request) throws IOException {
        byte[] bytes = request.getInputStream().readNBytes(262145);
        if (bytes.length > 262144) throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Webhook exceeds 256 KiB");
        return bytes;
    }
}
