package com.fraudguard.ingestion.service;

import com.fraudguard.ingestion.dto.response.WebhookReceipt;
import java.util.UUID;

public interface WooCommerceWebhookService {
    WebhookReceipt receive(UUID connection, byte[] body, String signature, String source, String topic);
    void ping(UUID connection, byte[] body);
}
