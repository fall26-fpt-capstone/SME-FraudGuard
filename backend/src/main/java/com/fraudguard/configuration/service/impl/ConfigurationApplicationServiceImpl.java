package com.fraudguard.configuration.service.impl;

import com.fraudguard.audit.service.AuditService;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.configuration.dto.request.ConfigurationApplicationRequests.*;
import com.fraudguard.configuration.dto.response.ConfigurationApplicationResponses.*;
import com.fraudguard.configuration.dto.response.ConfigurationResponses.Release;
import com.fraudguard.configuration.entity.*;
import com.fraudguard.configuration.repository.*;
import com.fraudguard.configuration.service.*;
import com.fraudguard.workspace.service.*;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.util.*;

@Service
@Transactional
public class ConfigurationApplicationServiceImpl implements ConfigurationApplicationService {
    private final AuthService auth;
    private final WorkspaceService workspaces;
    private final HandoverService handover;
    private final ConfigurationService configuration;
    private final ConfigurationEvaluator evaluator;
    private final ConfigurationApplicationRepository applications;
    private final OperatingConfigurationRepository operating;
    private final ConfigurationApplicationEventRepository events;
    private final AuditService audit;
    private final Clock clock;

    public ConfigurationApplicationServiceImpl(
            AuthService auth,
            WorkspaceService workspaces,
            HandoverService handover,
            ConfigurationService configuration,
            ConfigurationEvaluator evaluator,
            ConfigurationApplicationRepository applications,
            OperatingConfigurationRepository operating,
            ConfigurationApplicationEventRepository events,
            AuditService audit,
            Clock clock) {
        this.auth = auth;
        this.workspaces = workspaces;
        this.handover = handover;
        this.configuration = configuration;
        this.evaluator = evaluator;
        this.applications = applications;
        this.operating = operating;
        this.events = events;
        this.audit = audit;
        this.clock = clock;
    }

    public Operation operation(UUID actor, UUID session, UUID workspace) {
        read(actor, session, workspace);
        var state = handover.lockForVerifiedPayment(workspace);
        var active = configuration.operational(workspace);
        var current = operating.findById(workspace).orElse(null);
        return new Operation(
                workspace,
                active.id(),
                active.number(),
                state.activatedAt(),
                current == null ? state.activatedAt() : current.getAppliedAt(),
                current == null ? null : current.getApplicationId());
    }

    public Application submit(UUID actor, UUID session, UUID workspace, Submit request) {
        role(actor, session, Role.IMPLEMENTATION_STAFF);
        workspaces.requireConfigurationAccess(actor, session, workspace, true);
        var current = configuration.operational(workspace);
        if (!current.id().equals(request.baseReleaseId()))
            throw conflict("Operational release changed; reload before submitting");
        if (current.id().equals(request.releaseId()))
            throw conflict("Candidate is already the operational release");
        var candidate = configuration.release(actor, session, workspace, request.releaseId());
        requireEligible(actor, session, workspace, candidate);
        var pending =
                applications.findByWorkspaceIdAndStatusIn(
                        workspace, List.of("SUBMITTED", "APPROVED"));
        if (pending.isPresent()) {
            var old = pending.get();
            if (issue(actor, session, workspace, old) == null)
                throw conflict("An application is already pending review or acceptance");
            old.supersede();
            applications.saveAndFlush(old);
            event(
                    old,
                    actor,
                    "SUPERSEDED",
                    "Replaced by a submission for current tested configuration");
        }
        var app =
                applications.saveAndFlush(
                        new ConfigurationApplication(
                                workspace,
                                current.id(),
                                candidate.id(),
                                request.confirmationReference().strip(),
                                actor,
                                now()));
        event(app, actor, "SUBMITTED", request.confirmationReference().strip());
        return view(actor, session, app);
    }

    public Application get(UUID actor, UUID session, UUID workspace, UUID id) {
        read(actor, session, workspace);
        return view(actor, session, find(workspace, id));
    }

    public Applications list(UUID actor, UUID session, UUID workspace, int page, int size) {
        read(actor, session, workspace);
        pagination(page, size);
        var result =
                applications.findByWorkspaceIdOrderBySubmittedAtDescIdDesc(
                        workspace, PageRequest.of(page, size));
        return new Applications(
                result.stream().map(a -> view(actor, session, a)).toList(),
                page,
                size,
                result.getTotalElements(),
                result.getTotalPages());
    }

    public Application review(UUID actor, UUID session, UUID workspace, UUID id, Review request) {
        role(actor, session, Role.PLATFORM_ADMIN);
        read(actor, session, workspace);
        handover.lockForVerifiedPayment(workspace);
        var app = find(workspace, id);
        version(app, request.version());
        status(app, "SUBMITTED");
        if (request.approved()) requireNoIssue(actor, session, workspace, app);
        else if (note(request.comment()) == null)
            throw bad("Explain why the application is returned");
        app.review(actor, request.approved(), now());
        applications.saveAndFlush(app);
        event(app, actor, request.approved() ? "APPROVED" : "RETURNED", note(request.comment()));
        return view(actor, session, app);
    }

    public Application changes(UUID actor, UUID session, UUID workspace, UUID id, Changes request) {
        ownAdmin(actor, session, workspace);
        read(actor, session, workspace);
        handover.lockForVerifiedPayment(workspace);
        var app = find(workspace, id);
        version(app, request.version());
        if (!pending(app)) throw conflict("Only a pending application may be returned for changes");
        app.changes();
        applications.saveAndFlush(app);
        event(app, actor, "CHANGES_REQUESTED", request.comment().strip());
        return view(actor, session, app);
    }

    public Application apply(UUID actor, UUID session, UUID workspace, UUID id, Apply request) {
        ownAdmin(actor, session, workspace);
        read(actor, session, workspace);
        handover.lockForVerifiedPayment(workspace);
        if (!request.accepted()) throw bad("Explicit enterprise acceptance is required");
        var app = find(workspace, id);
        version(app, request.version());
        if (app.getStatus().equals("APPLIED")) return view(actor, session, app);
        status(app, "APPROVED");
        requireNoIssue(actor, session, workspace, app);
        Instant now = now();
        app.apply(actor, now);
        applications.saveAndFlush(app);
        var current = operating.findById(workspace).orElse(null);
        if (current == null)
            operating.saveAndFlush(
                    new OperatingConfiguration(workspace, app.getReleaseId(), id, now));
        else {
            current.replace(app.getReleaseId(), id, now);
            operating.flush();
        }
        event(app, actor, "APPLIED", "Enterprise explicitly accepted the reviewed configuration");
        return view(actor, session, app);
    }

    public History history(UUID actor, UUID session, UUID workspace, UUID id, int page, int size) {
        read(actor, session, workspace);
        find(workspace, id);
        pagination(page, size);
        var result =
                events.findByApplicationIdOrderByApplicationVersionAscIdAsc(
                        id, PageRequest.of(page, size));
        return new History(
                result.stream()
                        .map(
                                e ->
                                        new Event(
                                                e.getId(),
                                                e.getActorId(),
                                                e.getAction(),
                                                e.getApplicationVersion(),
                                                e.getNote(),
                                                e.getOccurredAt()))
                        .toList(),
                page,
                size,
                result.getTotalElements(),
                result.getTotalPages());
    }

    private String issue(UUID actor, UUID session, UUID workspace, ConfigurationApplication app) {
        if (!app.getBaseReleaseId().equals(configuration.operational(workspace).id()))
            return "BASE_RELEASE_CHANGED";
        return candidateIssue(
                actor,
                session,
                workspace,
                configuration.release(actor, session, workspace, app.getReleaseId()));
    }

    private String candidateIssue(UUID actor, UUID session, UUID workspace, Release r) {
        if (r.readinessAt() == null || r.readinessBy() == null) return "READINESS_REQUIRED";
        if (!workspaces.staffAssigned(workspace, r.readinessBy())) return "READINESS_REVOKED";
        var draft = configuration.get(actor, session, workspace);
        if (draft.version() != r.draftVersion()) return "DRAFT_CHANGED";
        if (draft.specificationVersion() != r.specificationVersion()
                || workspaces.specification(actor, session, workspace).version()
                        != r.specificationVersion()) return "SPECIFICATION_CHANGED";
        if (!r.evaluatorVersion().equals(evaluator.version())) return "EVALUATOR_CHANGED";
        return null;
    }

    private void requireEligible(UUID actor, UUID session, UUID workspace, Release r) {
        String problem = candidateIssue(actor, session, workspace, r);
        if (problem != null) throw conflict(problem);
    }

    private void requireNoIssue(
            UUID actor, UUID session, UUID workspace, ConfigurationApplication app) {
        String problem = issue(actor, session, workspace, app);
        if (problem != null) throw conflict(problem);
    }

    private Application view(UUID actor, UUID session, ConfigurationApplication a) {
        return new Application(
                a.getId(),
                a.getWorkspaceId(),
                a.getVersion(),
                a.getBaseReleaseId(),
                a.getReleaseId(),
                a.getStatus(),
                a.getConfirmationReference(),
                a.getSubmittedBy(),
                a.getSubmittedAt(),
                a.getReviewedBy(),
                a.getReviewedAt(),
                a.getAppliedBy(),
                a.getAppliedAt(),
                pending(a) ? issue(actor, session, a.getWorkspaceId(), a) : null);
    }

    private boolean pending(ConfigurationApplication a) {
        return Set.of("SUBMITTED", "APPROVED").contains(a.getStatus());
    }

    private ConfigurationApplication find(UUID workspace, UUID id) {
        return applications
                .findByIdAndWorkspaceId(id, workspace)
                .orElseThrow(
                        () ->
                                new ResponseStatusException(
                                        HttpStatus.NOT_FOUND,
                                        "Configuration application not found"));
    }

    private void version(ConfigurationApplication a, long expected) {
        if (a.getVersion() != expected) throw conflict("Application changed; reload");
    }

    private void status(ConfigurationApplication a, String expected) {
        if (!a.getStatus().equals(expected)) throw conflict("Application is not " + expected);
    }

    private void read(UUID actor, UUID session, UUID workspace) {
        workspaces.requireConfigurationAccess(actor, session, workspace, false);
    }

    private void role(UUID actor, UUID session, Role role) {
        var a = auth.resolveSession(actor, session);
        if (a.mustChangePassword() || a.role() != role)
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Configuration workflow role required");
    }

    private void ownAdmin(UUID actor, UUID session, UUID workspace) {
        role(actor, session, Role.SME_ADMIN);
        if (!workspace.equals(auth.resolveSession(actor, session).workspaceId()))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found");
    }

    private void pagination(int page, int size) {
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE)
            throw bad("Invalid pagination");
    }

    private String note(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    private Instant now() {
        return clock.instant().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
    }

    private void event(ConfigurationApplication a, UUID actor, String action, String note) {
        events.save(new ConfigurationApplicationEvent(a, actor, action, note, now()));
        audit.record(a.getWorkspaceId(), actor, "CONFIG_UPDATE_" + action, a.getId());
    }

    private ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }

    private ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
