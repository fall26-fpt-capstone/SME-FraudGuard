package com.fraudguard.ingestion.dto.response;

public record MerchantReceipt(String status, IngestionResponses.Receipt transaction) {}
