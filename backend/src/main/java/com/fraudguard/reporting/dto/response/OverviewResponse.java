package com.fraudguard.reporting.dto.response;

import com.fraudguard.subscription.dto.response.PlanType;

import java.time.Instant;
import java.util.*;

public record OverviewResponse(
        UUID workspaceId,
        Instant asOf,
        PlanType planType,
        long transactions,
        Map<String, Long> detection,
        Map<String, Long> cases) {}
