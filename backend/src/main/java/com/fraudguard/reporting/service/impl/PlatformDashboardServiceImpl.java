package com.fraudguard.reporting.service.impl;

import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.reporting.dto.response.PlatformDashboard;
import com.fraudguard.reporting.dto.response.PlatformDashboard.*;
import com.fraudguard.reporting.service.PlatformDashboardService;
import com.fraudguard.subscription.service.SubscriptionAnalyticsService;
import com.fraudguard.workspace.service.WorkspaceService;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
@Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ)
public class PlatformDashboardServiceImpl implements PlatformDashboardService {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final AuthService auth;
    private final WorkspaceService workspaces;
    private final SubscriptionAnalyticsService subscriptions;
    private final Clock clock;

    public PlatformDashboardServiceImpl(AuthService auth, WorkspaceService workspaces,
                                        SubscriptionAnalyticsService subscriptions, Clock clock) {
        this.auth = auth;
        this.workspaces = workspaces;
        this.subscriptions = subscriptions;
        this.clock = clock;
    }

    public PlatformDashboard dashboard(UUID actor, UUID session, LocalDate from, LocalDate to,
                                       Granularity granularity, String currency) {
        var account = auth.resolveSession(actor, session);
        if (account.mustChangePassword() || account.role() != Role.PLATFORM_ADMIN)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Platform Admin required");
        if (from == null || to == null || granularity == null || currency == null
                || !currency.matches("[A-Z]{3}") || from.getYear() < 1 || to.getYear() > 9999
                || !from.isBefore(to) || ChronoUnit.DAYS.between(from, to) > 366)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Use [from,to) of 1 to 366 days and a three-letter uppercase currency");
        var previousFrom = from.minusDays(ChronoUnit.DAYS.between(from, to));
        if (previousFrom.getYear() < 1)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Comparison period precedes year 1");
        var now = clock.instant();
        var metrics = subscriptions.platformMetrics(previousFrom.atStartOfDay(ZONE).toInstant(),
                to.atStartOfDay(ZONE).toInstant(), currency, now);
        var enterpriseCounts = workspaces.operationalCounts();
        long total = enterpriseCounts.get("enterprises"), activated = enterpriseCounts.get("activeEnterprises");
        Map<LocalDate, Totals> points = new TreeMap<>();
        for (var day = from; day.isBefore(to); day = day.plusDays(1))
            points.putIfAbsent(bucket(day, granularity), new Totals());
        Map<String, Totals> sources = new TreeMap<>();
        sources.put("PLATFORM_ALLOCATION", new Totals());
        sources.put("VNPAY", new Totals());
        var current = new Totals();
        var previous = new Totals();
        for (var row : metrics.revenue()) {
            if (row.date().isBefore(from)) {
                previous.add(row.amount(), row.events());
            } else {
                current.add(row.amount(), row.events());
                points.get(bucket(row.date(), granularity)).add(row.amount(), row.events());
                sources.computeIfAbsent(row.source(), ignored -> new Totals()).add(row.amount(), row.events());
            }
        }
        String change = previous.amount.signum() == 0 ? null : current.amount.subtract(previous.amount)
                .multiply(BigDecimal.valueOf(100)).divide(previous.amount, 2, RoundingMode.HALF_UP).toPlainString();
        var revenue = new Revenue(currency, money(current.amount), current.events, money(previous.amount), change,
                sources.entrySet().stream().map(e -> new Source(e.getKey(), money(e.getValue().amount), e.getValue().events)).toList(),
                points.entrySet().stream().map(e -> new Point(e.getKey(), money(e.getValue().amount), e.getValue().events)).toList());
        return new PlatformDashboard(now, ZONE.getId(), new PlatformDashboard.Period(from, to, previousFrom, from, granularity),
                new Enterprises(total, activated, total - activated, activated - metrics.activeSubscriptions(),
                        metrics.activeSubscriptions(), metrics.expiredSubscriptions()), metrics.availableOffers(), revenue);
    }

    private static LocalDate bucket(LocalDate date, Granularity granularity) {
        return granularity == Granularity.MONTH ? date.withDayOfMonth(1) : date;
    }

    private static String money(BigDecimal amount) {
        return amount.stripTrailingZeros().toPlainString();
    }

    private static final class Totals {
        BigDecimal amount = BigDecimal.ZERO;
        long events;
        void add(BigDecimal value, long count) { amount = amount.add(value); events += count; }
    }
}
