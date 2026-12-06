package com.fraudguard.reporting.service;

import com.fraudguard.reporting.dto.response.PlatformOperations;

import java.time.Instant;
import java.util.UUID;

public interface PlatformMonitoringService {
    PlatformOperations operations(UUID actor, UUID session, Instant from, Instant to);
}
