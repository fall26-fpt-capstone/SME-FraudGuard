package com.fraudguard.reporting.dto.response;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public record PlatformDashboard(
        Instant generatedAt,
        String timezone,
        Period period,
        Enterprises enterprises,
        long availableOffers,
        Revenue revenue) {
    public enum Granularity { DAY, MONTH }
    public record Period(LocalDate from, LocalDate to, LocalDate previousFrom,
                         LocalDate previousTo, Granularity granularity) { }
    public record Enterprises(long total, long activated, long onboarding,
                              long free, long subscription, long expiredSubscription) { }
    // Decimal strings keep monetary precision in JavaScript clients.
    public record Revenue(String currency, String recognizedAmount, long recognitionCount,
                          String previousAmount, String changePercent,
                          List<Source> sources, List<Point> series) { }
    public record Source(String source, String amount, long recognitionCount) { }
    public record Point(LocalDate date, String amount, long recognitionCount) { }
}
