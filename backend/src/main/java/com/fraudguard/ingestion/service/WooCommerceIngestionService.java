package com.fraudguard.ingestion.service;

import com.fraudguard.ingestion.dto.response.MerchantReceipt;

import java.util.UUID;

public interface WooCommerceIngestionService {
    MerchantReceipt receive(
            UUID connection, byte[] body, String signature, String source, String topic);

    void ping(UUID connection, byte[] body);
}
