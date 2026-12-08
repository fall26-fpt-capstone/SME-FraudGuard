package com.fraudguard.reporting.service;

import com.fraudguard.reporting.dto.response.PlatformDashboard;
import com.fraudguard.reporting.dto.response.PlatformDashboard.Granularity;
import java.time.LocalDate;
import java.util.UUID;

public interface PlatformDashboardService {
    PlatformDashboard dashboard(UUID actor, UUID session, LocalDate from, LocalDate to,
                                Granularity granularity, String currency);
}
