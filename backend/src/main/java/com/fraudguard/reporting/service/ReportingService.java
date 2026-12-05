package com.fraudguard.reporting.service;

import com.fraudguard.reporting.dto.response.OverviewResponse;

import java.util.UUID;

public interface ReportingService {
    OverviewResponse overview(UUID actor, UUID session);

    byte[] exportCase(UUID actor, UUID session, UUID caseId);
}
