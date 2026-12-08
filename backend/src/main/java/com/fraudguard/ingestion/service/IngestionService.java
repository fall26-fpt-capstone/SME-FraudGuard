package com.fraudguard.ingestion.service;

import com.fraudguard.ingestion.dto.request.IngestionRequests.*;
import com.fraudguard.ingestion.dto.response.IngestionResponses.*;

import java.util.*;

public interface IngestionService {
    UUID authenticate(String apiKey);

    IssuedKey issue(
            UUID actor,
            UUID session,
            UUID workspace,
            com.fraudguard.ingestion.dto.request.IngestionRequests.Key request);

    List<com.fraudguard.ingestion.dto.response.IngestionResponses.Key> keys(
            UUID actor, UUID session, UUID workspace);

    void revoke(UUID actor, UUID session, UUID workspace, UUID keyId);

    Receipt submit(String apiKey, Submit request);

    /** Trusted internal boundary; caller holds an enabled merchant connection lock and verifies its signature. */
    Receipt submitMerchant(UUID workspace, Submit request);

    Receipt importRow(
            UUID actor,
            UUID session,
            UUID expectedRelease,
            String transactionId,
            java.time.Instant occurredAt,
            com.fasterxml.jackson.databind.JsonNode row);

    Transactions list(UUID actor, UUID session, int page, int size);

    Transaction get(UUID actor, UUID session, UUID transaction);

    Map<String, Object> reveal(UUID actor, UUID session, UUID transaction, Reveal request);

    Receipt recover(UUID actor, UUID session, UUID transaction);

    Transaction getForCase(UUID actor, UUID session, UUID caseId, UUID transaction);

    Map<String, Object> revealForCase(
            UUID actor, UUID session, UUID caseId, UUID transaction, Reveal request);

    long count(UUID workspace);

    Map<String, Long> periodCounts(UUID workspace, java.time.Instant from, java.time.Instant to);

    Map<String, Long> operationalCounts(java.time.Instant from, java.time.Instant to);
}
