package com.fraudguard.reporting.service.impl;

import com.fraudguard.audit.service.AuditService;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.detection.service.DetectionService;
import com.fraudguard.ingestion.service.IngestionService;
import com.fraudguard.investigation.service.InvestigationService;
import com.fraudguard.reporting.dto.response.OverviewResponse;
import com.fraudguard.reporting.service.ReportingService;
import com.fraudguard.subscription.service.SubscriptionService;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.*;

@Service
@Transactional
public class ReportingServiceImpl implements ReportingService {
    private final AuthService auth;
    private final SubscriptionService subscriptions;
    private final IngestionService ingestion;
    private final DetectionService detection;
    private final InvestigationService investigation;
    private final AuditService audit;
    private final Clock clock;

    public ReportingServiceImpl(
            AuthService auth,
            SubscriptionService subscriptions,
            IngestionService ingestion,
            DetectionService detection,
            InvestigationService investigation,
            AuditService audit,
            Clock clock) {
        this.auth = auth;
        this.subscriptions = subscriptions;
        this.ingestion = ingestion;
        this.detection = detection;
        this.investigation = investigation;
        this.audit = audit;
        this.clock = clock;
    }

    public OverviewResponse overview(UUID actor, UUID session) {
        var a = auth.resolveSession(actor, session);
        if (a.mustChangePassword()
                || a.workspaceId() == null
                || !Set.of(Role.OPERATOR, Role.SME_ADMIN).contains(a.role()))
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Enterprise overview access required");
        var now = clock.instant();
        return new OverviewResponse(
                a.workspaceId(),
                now,
                subscriptions.entitlement(a.workspaceId(), now).planType(),
                ingestion.count(a.workspaceId()),
                detection.counts(a.workspaceId()),
                investigation.counts(a.workspaceId()));
    }

    public byte[] exportCase(UUID actor, UUID session, UUID id) {
        var c = investigation.get(actor, session, id);
        var reports = investigation.reports(actor, session, id);
        var text =
                new StringBuilder(
                        "\uFEFFcase_id,title,status,final_conclusion,report_number,findings,proposed_conclusion\r\n");
        if (reports.isEmpty())
            row(
                    text,
                    List.of(
                            id.toString(),
                            c.title(),
                            c.status(),
                            c.conclusion() == null ? "" : c.conclusion().name(),
                            "",
                            "",
                            ""));
        else
            for (var r : reports)
                row(
                        text,
                        List.of(
                                id.toString(),
                                c.title(),
                                c.status(),
                                c.conclusion() == null ? "" : c.conclusion().name(),
                                Long.toString(r.number()),
                                r.findings(),
                                r.proposedConclusion().name()));
        audit.record(
                auth.resolveSession(actor, session).workspaceId(),
                actor,
                "CASE_REPORT_EXPORTED",
                id);
        return text.toString().getBytes(StandardCharsets.UTF_8);
    }

    private void row(StringBuilder out, List<String> values) {
        out.append(
                        values.stream()
                                .map(this::cell)
                                .collect(java.util.stream.Collectors.joining(",")))
                .append("\r\n");
    }

    private String cell(String value) {
        String text = value;
        int start = 0;
        while (start < value.length()
                && (Character.isWhitespace(value.charAt(start))
                        || Character.isISOControl(value.charAt(start))
                        || value.charAt(start) == '\uFEFF')) start++;
        String trimmed = value.substring(start);
        if (!trimmed.isEmpty()
                && ("=+-@".indexOf(trimmed.charAt(0)) >= 0
                        || value.charAt(0) == '\t'
                        || value.charAt(0) == '\r')) text = "'" + value;
        return "\"" + text.replace("\"", "\"\"") + "\"";
    }
}
