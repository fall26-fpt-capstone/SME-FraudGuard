package com.fraudguard.reporting.dto.response;

import com.fraudguard.reporting.dto.request.GenerateReportRequest.Category;

import java.time.Instant;
import java.util.*;

public record EnterpriseReport(
        UUID id,
        UUID workspaceId,
        UUID generatedBy,
        Instant generatedAt,
        Instant from,
        Instant to,
        Category category,
        String status,
        Map<String, Long> counts) {}
