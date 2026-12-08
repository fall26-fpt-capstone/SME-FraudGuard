package com.fraudguard.investigation.service.impl;

import com.fasterxml.jackson.databind.*;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.auth.dto.response.*;
import com.fraudguard.auth.service.*;
import com.fraudguard.detection.service.DetectionService;
import com.fraudguard.detection.dto.response.DetectionResponses.Alert;
import com.fraudguard.integration.storage.service.PayloadProtector;
import com.fraudguard.integration.storage.service.ProtectedFileStorage;
import com.fraudguard.integration.storage.service.DocumentFiles;
import com.fraudguard.investigation.dto.request.CaseRequests;
import com.fraudguard.investigation.dto.response.CaseResponses.*;
import com.fraudguard.investigation.entity.*;
import com.fraudguard.investigation.repository.*;
import com.fraudguard.investigation.service.InvestigationService;
import com.fraudguard.notification.service.NotificationService;
import com.fraudguard.subscription.dto.response.PlanType;
import com.fraudguard.subscription.service.SubscriptionService;
import com.fraudguard.workspace.service.HandoverService;

import org.springframework.data.domain.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.*;

@Service
@Transactional
public class InvestigationServiceImpl implements InvestigationService {
    public Map<String, Long> periodCounts(
            UUID workspace, java.time.Instant from, java.time.Instant to) {
        return Map.of(
                "openedCases",
                cases.countPeriod(workspace, from, to),
                "currentlyClosedCases",
                cases.countClosedPeriod(workspace, from, to));
    }

    private final AuthService auth;
    private final AccountProvisioningService accounts;
    private final HandoverService handover;
    private final SubscriptionService subscriptions;
    private final DetectionService detection;
    private final PayloadProtector protector;
    private final ProtectedFileStorage files;
    private final InvestigationCaseRepository cases;
    private final CaseAlertRepository links;
    private final InvestigationReportRepository reports;
    private final InvestigationEventRepository history;
    private final ObjectMapper json;
    private final Clock clock;
    private final AuditService audit;
    private final NotificationService notifications;

    public InvestigationServiceImpl(
            AuthService auth,
            AccountProvisioningService accounts,
            HandoverService handover,
            SubscriptionService subscriptions,
            DetectionService detection,
            PayloadProtector protector,
            ProtectedFileStorage files,
            InvestigationCaseRepository cases,
            CaseAlertRepository links,
            InvestigationReportRepository reports,
            InvestigationEventRepository history,
            ObjectMapper json,
            Clock clock,
            AuditService audit,
            NotificationService notifications) {
        this.auth = auth;
        this.accounts = accounts;
        this.handover = handover;
        this.subscriptions = subscriptions;
        this.detection = detection;
        this.protector = protector;
        this.files = files;
        this.cases = cases;
        this.links = links;
        this.reports = reports;
        this.history = history;
        this.json = json;
        this.clock = clock;
        this.audit = audit;
        this.notifications = notifications;
    }

    public Case create(UUID actor, UUID session, CaseRequests.Create request) {
        var a = operator(actor, session);
        var state = handover.lockForVerifiedPayment(a.workspaceId());
        if (state.activatedAt() == null
                || subscriptions.entitlement(a.workspaceId(), clock.instant()).planType()
                        != PlanType.SUBSCRIPTION)
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Active Subscription required to open a new case");
        for (UUID alertId : request.alertIds()) {
            var alert = detection.eligibleAlert(a.workspaceId(), alertId);
            if (!alert.source().equals("AI")) throw bad("Only AI Alerts may open cases");
            if (links.existsByAlertId(alertId))
                throw conflict("An alert already belongs to a case");
        }
        UUID id = UUID.randomUUID();
        var c =
                cases.saveAndFlush(
                        new InvestigationCase(
                                id,
                                a.workspaceId(),
                                actor,
                                protector.encrypt(
                                        context(a.workspaceId(), id),
                                        write(
                                                Map.of(
                                                        "title",
                                                        request.title().strip(),
                                                        "description",
                                                        request.description().strip()))),
                                clock.instant()));
        request.alertIds().forEach(alertId -> links.save(new CaseAlert(id, alertId)));
        links.flush();
        event(c, actor, "CASE_OPENED", "Case opened from eligible AI Alerts");
        return view(c);
    }

    public Cases list(UUID actor, UUID session, int page, int size) {
        var a = reader(actor, session);
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE)
            throw bad("Invalid pagination");
        var result =
                cases.visible(
                        a.workspaceId(),
                        actor,
                        a.role() != Role.INVESTIGATOR,
                        PageRequest.of(
                                page, size, Sort.by(Sort.Direction.DESC, "updatedAt", "id")));
        return new Cases(
                result.getContent().stream().map(this::view).toList(),
                page,
                size,
                result.getTotalElements(),
                result.getTotalPages());
    }

    public Case get(UUID actor, UUID session, UUID id) {
        return view(access(reader(actor, session), id));
    }

    public List<Investigator> investigators(UUID actor, UUID session, UUID id) {
        var a = operator(actor, session);
        access(a, id);
        return accounts.list(a.workspaceId()).stream()
                .filter(this::eligibleInvestigator)
                .map(target -> new Investigator(target.id(), target.displayName()))
                .toList();
    }

    public List<Alert> alerts(UUID actor, UUID session, UUID id) {
        var c = access(reader(actor, session), id);
        return links.findByCaseId(c.getId()).stream()
                .map(link -> detection.eligibleAlert(c.getWorkspaceId(), link.getAlertId()))
                .toList();
    }

    public Case assign(UUID actor, UUID session, UUID id, CaseRequests.Assign request) {
        var a = operator(actor, session);
        lock(a);
        var c = access(a, id);
        version(c, request.version());
        editable(c);
        var target = accounts.get(a.workspaceId(), request.investigatorId());
        if (!eligibleInvestigator(target))
            throw bad("Select an enabled password-ready Investigator");
        c.assign(target.id(), clock.instant());
        cases.saveAndFlush(c);
        event(c, actor, "INVESTIGATOR_ASSIGNED", request.note());
        return view(c);
    }

    public Case start(UUID actor, UUID session, UUID id, CaseRequests.Start request) {
        var a = operator(actor, session);
        lock(a);
        var c = access(a, id);
        version(c, request.version());
        editable(c);
        c.assign(actor, clock.instant());
        cases.saveAndFlush(c);
        event(c, actor, "SELF_INVESTIGATION_STARTED", request.note());
        return view(c);
    }

    public Case note(UUID actor, UUID session, UUID id, CaseRequests.Note request) {
        var a = reader(actor, session);
        if (a.role() == Role.SME_ADMIN) throw forbidden();
        lock(a);
        var c = access(a, id);
        version(c, request.version());
        if (!c.getStatus().equals("INVESTIGATING") || !actor.equals(c.getAssignedTo()))
            throw conflict("Only the assigned investigator may save findings during investigation");
        var permitted =
                links.findByCaseId(id).stream()
                        .map(
                                l ->
                                        detection
                                                .eligibleAlert(a.workspaceId(), l.getAlertId())
                                                .transactionId())
                        .collect(java.util.stream.Collectors.toSet());
        if (!permitted.containsAll(request.transactionIds()))
            throw bad("Evidence transaction is not linked to this case");
        // Force a version change even with a fixed test clock or multiple updates in one
        // microsecond.
        c.touch(
                clock.instant().isAfter(c.getUpdatedAt())
                        ? clock.instant()
                        : c.getUpdatedAt().plusNanos(1000));
        cases.saveAndFlush(c);
        event(
                c,
                actor,
                "FINDINGS_SAVED",
                write(
                        Map.of(
                                "findings",
                                request.findings().strip(),
                                "transactionIds",
                                request.transactionIds())));
        return view(c);
    }

    public Report submit(UUID actor, UUID session, UUID id, CaseRequests.Report request) {
        return submitReport(actor, session, id, request, null, null);
    }

    public Report submitWithAttachment(UUID actor, UUID session, UUID id, CaseRequests.Report request,
            String fileName, byte[] content) {
        return submitReport(actor, session, id, request, fileName, content);
    }

    private Report submitReport(UUID actor, UUID session, UUID id, CaseRequests.Report request,
            String fileName, byte[] content) {
        var a = reader(actor, session);
        if (a.role() == Role.SME_ADMIN) throw forbidden();
        lock(a);
        var c = access(a, id);
        version(c, request.version());
        if (!c.getStatus().equals("INVESTIGATING") || !actor.equals(c.getAssignedTo()))
            throw conflict("Only the assigned investigator may submit during investigation");
        long number =
                reports.findByCaseIdOrderByNumberDesc(id).stream()
                        .findFirst()
                        .map(r -> r.getNumber() + 1)
                        .orElse(1L);
        var details = new LinkedHashMap<String, Object>();
        details.put("findings", request.findings().strip());
        details.put("proposedConclusion", request.proposedConclusion());
        if (content != null || fileName != null) {
            DocumentFiles.validate(fileName, content);
            details.put("attachment", Map.of("fileName", fileName, "byteSize", content.length,
                    "storage", files.store(reportFileContext(c, number), content)));
        }
        String protectedReport =
                protector.encrypt(
                        context(a.workspaceId(), id) + ":report:" + number,
                        write(details));
        var report =
                reports.saveAndFlush(
                        new InvestigationReport(
                                id, number, actor, protectedReport, clock.instant()));
        c.submit(clock.instant());
        cases.saveAndFlush(c);
        event(c, actor, "REPORT_SUBMITTED", "Submitted report " + number);
        return view(c, report);
    }

    public byte[] reportAttachment(UUID actor, UUID session, UUID id, UUID reportId) {
        var c = access(reader(actor, session), id);
        var report = reports.findByIdAndCaseId(reportId, id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Report not found"));
        var attachment = reportDetails(c, report).path("attachment");
        if (!attachment.has("storage"))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Report attachment not found");
        byte[] content = files.read(reportFileContext(c, report.getNumber()), attachment.path("storage").asText());
        audit.record(c.getWorkspaceId(), actor, "REPORT_ATTACHMENT_DOWNLOADED", reportId);
        return content;
    }

    private String reportFileContext(InvestigationCase c, long number) {
        return context(c.getWorkspaceId(), c.getId()) + ":report:" + number + ":attachment";
    }

    public Case review(UUID actor, UUID session, UUID id, CaseRequests.Review request) {
        var a = operator(actor, session);
        lock(a);
        var c = access(a, id);
        version(c, request.version());
        if (!c.getStatus().equals("PENDING_REVIEW"))
            throw conflict("A submitted report must be pending review");
        if (request.approved() && request.conclusion() == null)
            throw bad("An explicit final conclusion is required");
        c.review(request.approved(), request.conclusion(), clock.instant());
        cases.saveAndFlush(c);
        event(
                c,
                actor,
                request.approved() ? "CASE_CLOSED" : "ADDITIONAL_WORK_REQUESTED",
                request.note());
        return view(c);
    }

    public List<Report> reports(UUID actor, UUID session, UUID id) {
        var c = access(reader(actor, session), id);
        return reports.findByCaseIdOrderByNumberDesc(id).stream().map(r -> view(c, r)).toList();
    }

    public List<Event> history(UUID actor, UUID session, UUID id) {
        var c = access(reader(actor, session), id);
        return history.findByCaseIdOrderByOccurredAtAscIdAsc(id).stream()
                .map(
                        e ->
                                new Event(
                                        e.getId(),
                                        e.getActorId(),
                                        e.getAction(),
                                        e.getCaseVersion(),
                                        protector.decrypt(
                                                context(c.getWorkspaceId(), id) + ":history",
                                                e.getProtectedNote()),
                                        e.getOccurredAt()))
                .toList();
    }

    public void requireTransactionAccess(
            UUID actor, UUID session, UUID workspace, UUID caseId, UUID transactionId) {
        var a = reader(actor, session);
        if (!Objects.equals(workspace, a.workspaceId()) || a.role() == Role.SME_ADMIN)
            throw forbidden();
        lock(a);
        var c = access(a, caseId);
        if (links.findByCaseId(c.getId()).stream()
                .map(l -> detection.eligibleAlert(workspace, l.getAlertId()))
                .noneMatch(alert -> alert.transactionId().equals(transactionId)))
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND, "Transaction is not linked to this case");
    }

    public void requireRoleChangeSafe(UUID workspace, UUID account) {
        if (cases.existsByWorkspaceIdAndAssignedToAndStatusNot(workspace, account, "CLOSED"))
            throw conflict(
                    "Reassign active case responsibilities before changing role; locking remains"
                            + " permitted");
    }

    public Map<String, Long> counts(UUID workspace) {
        return Map.of(
                "open",
                cases.countByWorkspaceIdAndStatus(workspace, "OPEN"),
                "investigating",
                cases.countByWorkspaceIdAndStatus(workspace, "INVESTIGATING"),
                "pendingReview",
                cases.countByWorkspaceIdAndStatus(workspace, "PENDING_REVIEW"),
                "closed",
                cases.countByWorkspaceIdAndStatus(workspace, "CLOSED"));
    }

    private boolean eligibleInvestigator(PersonnelResponse target) {
        return target.enabled() && !target.setupPending() && target.deletedAt() == null
                && target.role() == Role.INVESTIGATOR;
    }

    private SessionResponse reader(UUID actor, UUID session) {
        var a = auth.resolveSession(actor, session);
        if (a.mustChangePassword()
                || a.workspaceId() == null
                || !Set.of(Role.OPERATOR, Role.INVESTIGATOR, Role.SME_ADMIN).contains(a.role()))
            throw forbidden();
        return a;
    }

    private SessionResponse operator(UUID actor, UUID session) {
        var a = reader(actor, session);
        if (a.role() != Role.OPERATOR) throw forbidden();
        return a;
    }

    private InvestigationCase access(SessionResponse a, UUID id) {
        return cases.findByIdAndWorkspaceId(id, a.workspaceId())
                .filter(
                        c ->
                                a.role() != Role.INVESTIGATOR
                                        || a.accountId().equals(c.getAssignedTo()))
                .orElseThrow(
                        () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Case not found"));
    }

    private void lock(SessionResponse a) {
        handover.lockForVerifiedPayment(a.workspaceId());
    }

    private void version(InvestigationCase c, long version) {
        if (c.getVersion() != version) throw conflict("Case changed; reload");
    }

    private void editable(InvestigationCase c) {
        if (!Set.of("OPEN", "INVESTIGATING").contains(c.getStatus()))
            throw conflict("Case cannot be assigned in its current state");
    }

    private Case view(InvestigationCase c) {
        var details =
                read(
                        protector.decrypt(
                                context(c.getWorkspaceId(), c.getId()), c.getProtectedDetails()));
        return new Case(
                c.getId(),
                c.getVersion(),
                details.path("title").asText(),
                details.path("description").asText(),
                c.getStatus(),
                c.getCreatedBy(),
                c.getAssignedTo(),
                c.getConclusion(),
                links.findByCaseId(c.getId()).stream().map(CaseAlert::getAlertId).toList(),
                c.getCreatedAt(),
                c.getUpdatedAt());
    }

    private Report view(InvestigationCase c, InvestigationReport r) {
        var details = reportDetails(c, r);
        var attachment = details.path("attachment");
        return new Report(
                r.getId(),
                r.getNumber(),
                r.getSubmittedBy(),
                details.path("findings").asText(),
                CaseRequests.Conclusion.valueOf(details.path("proposedConclusion").asText()),
                r.getSubmittedAt(),
                attachment.isObject()
                        ? new Attachment(attachment.path("fileName").asText(), attachment.path("byteSize").asLong())
                        : null);
    }

    private JsonNode reportDetails(InvestigationCase c, InvestigationReport r) {
        return read(protector.decrypt(context(c.getWorkspaceId(), c.getId()) + ":report:" + r.getNumber(),
                r.getProtectedReport()));
    }

    private void event(InvestigationCase c, UUID actor, String action, String note) {
        history.save(
                new InvestigationEvent(
                        c.getWorkspaceId(),
                        c.getId(),
                        actor,
                        action,
                        c.getVersion(),
                        protector.encrypt(
                                context(c.getWorkspaceId(), c.getId()) + ":history", note.strip()),
                        clock.instant()));
        audit.record(c.getWorkspaceId(), actor, action, c.getId());
        if (action.equals("REPORT_SUBMITTED"))
            accounts.list(c.getWorkspaceId()).stream()
                    .filter(a -> a.enabled() && a.role() == Role.OPERATOR)
                    .forEach(
                            a ->
                                    notifications.publish(
                                            c.getWorkspaceId(), a.id(), action, c.getId()));
        else if (c.getAssignedTo() != null)
            notifications.publish(c.getWorkspaceId(), c.getAssignedTo(), action, c.getId());
    }

    private String context(UUID workspace, UUID id) {
        return workspace + ":case:" + id;
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException("Case could not be encoded");
        }
    }

    private JsonNode read(String value) {
        try {
            return json.readTree(value);
        } catch (Exception e) {
            throw new IllegalStateException("Case could not be decoded");
        }
    }

    private ResponseStatusException forbidden() {
        return new ResponseStatusException(HttpStatus.FORBIDDEN, "Case action is not permitted");
    }

    private ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }

    private ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
