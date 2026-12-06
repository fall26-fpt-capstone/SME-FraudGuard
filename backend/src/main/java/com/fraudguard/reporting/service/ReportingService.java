package com.fraudguard.reporting.service;

import com.fraudguard.reporting.dto.request.GenerateReportRequest;
import com.fraudguard.reporting.dto.response.EnterpriseReport;
import com.fraudguard.reporting.dto.response.OverviewResponse;

import java.util.UUID;

public interface ReportingService {
    OverviewResponse overview(UUID actor, UUID session);

    byte[] exportCase(UUID actor, UUID session, UUID caseId);

    EnterpriseReport generate(
            UUID actor,
            UUID session,
            GenerateReportRequest request);

    EnterpriseReport report(
            UUID actor, UUID session, UUID id);

    byte[] exportReport(UUID actor, UUID session, UUID id);
}
