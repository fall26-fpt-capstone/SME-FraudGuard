package com.fraudguard.reporting.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.detection.service.DetectionService;
import com.fraudguard.ingestion.service.IngestionService;
import com.fraudguard.investigation.service.InvestigationService;
import com.fraudguard.reporting.dto.request.GenerateReportRequest;
import com.fraudguard.reporting.dto.response.EnterpriseReport;
import com.fraudguard.reporting.dto.response.OverviewResponse;
import com.fraudguard.reporting.entity.GeneratedReport;
import com.fraudguard.reporting.repository.GeneratedReportRepository;
import com.fraudguard.reporting.service.ReportingService;
import com.fraudguard.subscription.service.SubscriptionService;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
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
    private final GeneratedReportRepository generated;
    private final ObjectMapper json;

    public ReportingServiceImpl(
            AuthService auth,
            SubscriptionService subscriptions,
            IngestionService ingestion,
            DetectionService detection,
            InvestigationService investigation,
            AuditService audit,
            Clock clock,
            GeneratedReportRepository generated,
            ObjectMapper json) {
        this.auth = auth;
        this.subscriptions = subscriptions;
        this.ingestion = ingestion;
        this.detection = detection;
        this.investigation = investigation;
        this.audit = audit;
        this.clock = clock;
        this.generated = generated;
        this.json = json;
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

    private UUID enterprise(UUID actor, UUID session) {
        var a = auth.resolveSession(actor, session);
        if (a.mustChangePassword()
                || a.workspaceId() == null
                || !Set.of(Role.OPERATOR, Role.SME_ADMIN).contains(a.role()))
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Enterprise reporting access required");
        return a.workspaceId();
    }

    @Transactional(isolation = Isolation.REPEATABLE_READ)
    public EnterpriseReport generate(
            UUID actor,
            UUID session,
            GenerateReportRequest request) {
        var workspace = enterprise(actor, session);
        var from = request.from().truncatedTo(ChronoUnit.MICROS);
        var to = request.to().truncatedTo(ChronoUnit.MICROS);
        if (from.isBefore(Instant.parse("0001-01-01T00:00:00Z"))
                || to.isAfter(Instant.parse("9999-12-31T23:59:59Z"))
                || !from.isBefore(to)
                || Duration.between(from, to).compareTo(Duration.ofDays(366))
                        > 0)
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Use a non-empty period of at most 366 days");
        Map<String, Long> counts = new TreeMap<>();
        if (request.category()
                != GenerateReportRequest.Category
                        .INVESTIGATION) {
            counts.putAll(ingestion.periodCounts(workspace, from, to));
            counts.putAll(detection.periodCounts(workspace, from, to));
        }
        if (request.category()
                != GenerateReportRequest.Category.DETECTION)
            counts.putAll(investigation.periodCounts(workspace, from, to));
        try {
            var item =
                    generated.saveAndFlush(
                            new GeneratedReport(
                                    workspace,
                                    actor,
                                    clock.instant(),
                                    from,
                                    to,
                                    request.category().name(),
                                    json.writeValueAsString(counts)));
            audit.record(workspace, actor, "ENTERPRISE_REPORT_GENERATED", item.getId());
            return reportView(item);
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Report could not be encoded");
        }
    }

    public EnterpriseReport report(
            UUID actor, UUID session, UUID id) {
        return reportView(
                generated
                        .findByIdAndWorkspaceId(id, enterprise(actor, session))
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "Report not found")));
    }

    private EnterpriseReport reportView(
            GeneratedReport item) {
        try {
            return new EnterpriseReport(
                    item.getId(),
                    item.getWorkspaceId(),
                    item.getGeneratedBy(),
                    item.getGeneratedAt(),
                    item.getPeriodFrom(),
                    item.getPeriodTo(),
                    GenerateReportRequest.Category.valueOf(
                            item.getCategory()),
                    "COMPLETED",
                    json.readValue(
                            item.getCounts(),
                            new TypeReference<
                                    Map<String, Long>>() {}));
        } catch (JsonProcessingException ex) {
            throw new IllegalStateException("Report could not be read");
        }
    }

    public byte[] exportReport(UUID actor, UUID session, UUID id) {
        var item = report(actor, session, id);
        var out = new StringBuilder("\uFEFFreport_id,from,to,category,metric,count\r\n");
        item.counts().entrySet().stream()
                .sorted(Map.Entry.comparingByKey())
                .forEach(
                        v ->
                                row(
                                        out,
                                        List.of(
                                                id.toString(),
                                                item.from().toString(),
                                                item.to().toString(),
                                                item.category().name(),
                                                v.getKey(),
                                                v.getValue().toString())));
        audit.record(item.workspaceId(), actor, "ENTERPRISE_REPORT_EXPORTED", id);
        return out.toString().getBytes(StandardCharsets.UTF_8);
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
