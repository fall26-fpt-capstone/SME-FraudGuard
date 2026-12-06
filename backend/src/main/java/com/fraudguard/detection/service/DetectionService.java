package com.fraudguard.detection.service;

import com.fraudguard.configuration.dto.response.ConfigurationResponses.Release;
import com.fraudguard.detection.dto.request.AlertReviewRequest;
import com.fraudguard.detection.dto.response.DetectionResponses.*;

import java.time.Instant;
import java.util.*;

public interface DetectionService {
    /**
     * Trusted ingestion boundary; caller serializes on workspace and persists transaction
     * atomically.
     */
    Attempt process(
            UUID workspace,
            UUID transaction,
            Instant occurredAt,
            Release release,
            Map<String, Object> normalized,
            boolean recovery);

    Alerts alerts(UUID actor, UUID session, int page, int size);

    Alert alert(UUID actor, UUID session, UUID id);

    Alert review(
            UUID actor,
            UUID session,
            UUID id,
            AlertReviewRequest request);

    ReviewHistory reviewHistory(UUID actor, UUID session, UUID id, int page, int size);

    Alert eligibleAlert(UUID workspace, UUID id);

    List<Attempt> attempts(UUID workspace, UUID transaction);

    Map<String, Long> counts(UUID workspace);

    Map<String, Long> periodCounts(UUID workspace, java.time.Instant from, java.time.Instant to);

    Map<String, Long> operationalCounts(java.time.Instant from, java.time.Instant to);
}
