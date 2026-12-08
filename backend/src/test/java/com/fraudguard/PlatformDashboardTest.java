package com.fraudguard;

import com.fraudguard.auth.dto.response.*;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.reporting.dto.response.PlatformDashboard.Granularity;
import com.fraudguard.reporting.service.impl.PlatformDashboardServiceImpl;
import com.fraudguard.subscription.dto.response.PlatformSubscriptionMetrics;
import com.fraudguard.subscription.dto.response.PlatformSubscriptionMetrics.DailyRevenue;
import com.fraudguard.subscription.service.SubscriptionAnalyticsService;
import com.fraudguard.workspace.service.WorkspaceService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class PlatformDashboardTest {
    private final AuthService auth = mock(AuthService.class);
    private final WorkspaceService workspaces = mock(WorkspaceService.class);
    private final SubscriptionAnalyticsService subscriptions = mock(SubscriptionAnalyticsService.class);
    private final UUID actor = UUID.randomUUID(), session = UUID.randomUUID();
    private final Instant now = Instant.parse("2026-12-09T03:00:00Z");
    private final PlatformDashboardServiceImpl service = new PlatformDashboardServiceImpl(
            auth, workspaces, subscriptions, Clock.fixed(now, ZoneOffset.UTC));
    private final LocalDate from = LocalDate.parse("2026-12-01"), to = LocalDate.parse("2026-12-04");

    @BeforeEach void prepare() {
        identity(Role.PLATFORM_ADMIN, false);
        when(workspaces.operationalCounts()).thenReturn(Map.of("enterprises", 5L, "activeEnterprises", 3L));
    }

    @Test void aggregatesDecimalMoneyAndEqualLengthComparisonWithZeroFilledDays() {
        when(subscriptions.platformMetrics(any(), any(), eq("VND"), eq(now))).thenReturn(
                new PlatformSubscriptionMetrics(1, 1, 2, List.of(
                        row("2026-11-29", "VNPAY", "0.1", 1),
                        row("2026-12-01", "VNPAY", "0.1", 1),
                        row("2026-12-01", "PLATFORM_ALLOCATION", "0.2", 2))));
        var result = service.dashboard(actor, session, from, to, Granularity.DAY, "VND");
        verify(subscriptions).platformMetrics(Instant.parse("2026-11-27T17:00:00Z"),
                Instant.parse("2026-12-03T17:00:00Z"), "VND", now);
        assertThat(result.period().previousFrom()).isEqualTo(LocalDate.parse("2026-11-28"));
        assertThat(result.enterprises().free()).isEqualTo(2);
        assertThat(result.enterprises().onboarding()).isEqualTo(2);
        assertThat(result.revenue().recognizedAmount()).isEqualTo("0.3");
        assertThat(result.revenue().recognitionCount()).isEqualTo(3);
        assertThat(result.revenue().previousAmount()).isEqualTo("0.1");
        assertThat(result.revenue().changePercent()).isEqualTo("200.00");
        assertThat(result.revenue().series()).extracting(p -> p.amount()).containsExactly("0.3", "0", "0");
    }

    @Test void emptyPeriodHasZerosAndUndefinedGrowthAndMonthlyBucketsAreCalendarMonths() {
        when(subscriptions.platformMetrics(any(), any(), any(), any())).thenReturn(
                new PlatformSubscriptionMetrics(0, 0, 0, List.of()));
        var result = service.dashboard(actor, session, LocalDate.parse("2026-11-30"),
                to, Granularity.MONTH, "VND");
        assertThat(result.revenue().recognizedAmount()).isEqualTo("0");
        assertThat(result.revenue().changePercent()).isNull();
        assertThat(result.revenue().series()).extracting(p -> p.date())
                .containsExactly(LocalDate.parse("2026-11-01"), from);
        assertThat(result.revenue().sources()).hasSize(2);
    }

    @Test void rejectsEveryNonAdminAndMandatoryPasswordChangeBeforeQueryingBusinessData() {
        for (var role : Role.values()) {
            if (role == Role.PLATFORM_ADMIN) continue;
            identity(role, false);
            assertThatThrownBy(() -> service.dashboard(actor, session, from, to, Granularity.DAY, "VND"))
                    .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode().value()).isEqualTo(403));
        }
        identity(Role.PLATFORM_ADMIN, true);
        assertThatThrownBy(() -> service.dashboard(actor, session, from, to, Granularity.DAY, "VND"))
                .isInstanceOf(ResponseStatusException.class);
        verifyNoInteractions(subscriptions, workspaces);
    }

    @Test void rejectsEmptyReversedUnboundedPeriodsAndMalformedCurrency() {
        for (var end : List.of(from, from.minusDays(1), from.plusDays(367)))
            assertBad(from, end, "VND");
        assertBad(from, to, "vnd");
        assertBad(from, to, "VND' OR 1=1");
        assertBad(LocalDate.of(1, 1, 1), LocalDate.of(1, 1, 2), "VND");
        verifyNoInteractions(subscriptions, workspaces);
    }

    private void assertBad(LocalDate start, LocalDate end, String currency) {
        assertThatThrownBy(() -> service.dashboard(actor, session, start, end, Granularity.DAY, currency))
                .isInstanceOfSatisfying(ResponseStatusException.class, e -> assertThat(e.getStatusCode().value()).isEqualTo(400));
    }

    private void identity(Role role, boolean mustChange) {
        when(auth.resolveSession(actor, session)).thenReturn(
                new SessionResponse(actor, "synthetic", role, null, null, mustChange, "Synthetic"));
    }

    private DailyRevenue row(String date, String source, String amount, long count) {
        return new DailyRevenue(LocalDate.parse(date), source, new BigDecimal(amount), count);
    }
}
