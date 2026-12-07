package com.fraudguard.detection.service.impl;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.*;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.auth.dto.response.*;
import com.fraudguard.auth.service.AccountProvisioningService;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.configuration.dto.RuleConfiguration.Channel;
import com.fraudguard.configuration.dto.request.ConfigurationRequests.Samples;
import com.fraudguard.configuration.dto.response.ConfigurationResponses.Release;
import com.fraudguard.configuration.service.ConfigurationEvaluator;
import com.fraudguard.detection.dto.request.AlertReviewRequest;
import com.fraudguard.detection.dto.response.DetectionResponses.*;
import com.fraudguard.detection.entity.*;
import com.fraudguard.detection.repository.*;
import com.fraudguard.detection.service.AiConnectionService;
import com.fraudguard.detection.service.DetectionService;
import com.fraudguard.integration.ai.service.AiClassifier;
import com.fraudguard.notification.service.NotificationService;
import com.fraudguard.subscription.dto.response.PlanType;
import com.fraudguard.subscription.service.SubscriptionService;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.util.*;

@Service
@Transactional
public class DetectionServiceImpl implements DetectionService {
    public Map<String, Long> periodCounts(
            UUID workspace, java.time.Instant from, java.time.Instant to) {
        return Map.of(
                "attempts",
                attempts.countPeriod(workspace, from, to),
                "abnormalAttempts",
                attempts.countAbnormalPeriod(workspace, from, to));
    }

    public Map<String, Long> operationalCounts(java.time.Instant from, java.time.Instant to) {
        return Map.of(
                "aiAttempts",
                attempts.operationalCount("AI", from, to),
                "ruleAttempts",
                attempts.operationalCount("RULE", from, to),
                "fallbackAttempts",
                attempts.operationalCount("RULE_FALLBACK", from, to));
    }

    private final AuthService auth;
    private final SubscriptionService subscriptions;
    private final ConfigurationEvaluator evaluator;
    private final com.fraudguard.configuration.service.ConfigurationService configuration;
    private final AiClassifier ai;
    private final AiConnectionService aiConnection;
    private final DetectionAttemptRepository attempts;
    private final DetectionAlertRepository alerts;
    private final AlertReviewEventRepository reviews;
    private final ObjectMapper json;
    private final Clock clock;
    private final AccountProvisioningService accounts;
    private final AuditService audit;
    private final NotificationService notifications;

    public DetectionServiceImpl(
            AuthService auth,
            SubscriptionService subscriptions,
            ConfigurationEvaluator evaluator,
            com.fraudguard.configuration.service.ConfigurationService configuration,
            AiClassifier ai,
            AiConnectionService aiConnection,
            DetectionAttemptRepository attempts,
            DetectionAlertRepository alerts,
            AlertReviewEventRepository reviews,
            ObjectMapper json,
            Clock clock,
            AccountProvisioningService accounts,
            AuditService audit,
            NotificationService notifications) {
        this.auth = auth;
        this.subscriptions = subscriptions;
        this.evaluator = evaluator;
        this.configuration = configuration;
        this.ai = ai;
        this.aiConnection = aiConnection;
        this.attempts = attempts;
        this.alerts = alerts;
        this.reviews = reviews;
        this.json = json.copy().enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);
        this.clock = clock;
        this.accounts = accounts;
        this.audit = audit;
        this.notifications = notifications;
    }

    public Attempt process(
            UUID workspace,
            UUID transaction,
            Instant occurredAt,
            Release release,
            Map<String, Object> normalized,
            boolean recovery) {
        var previous =
                attempts.findByWorkspaceIdAndTransactionIdOrderByCreatedAtAsc(
                        workspace, transaction);
        if (!recovery && !previous.isEmpty()) return view(previous.getFirst());
        var aiResult = previous.stream().filter(a -> a.getSource().equals("AI")).findFirst();
        if (recovery && aiResult.isPresent()) return view(aiResult.get());
        boolean subscription =
                subscriptions
                                .entitlement(workspace, recovery ? occurredAt : clock.instant())
                                .planType()
                        == PlanType.SUBSCRIPTION;
        if (recovery
                && (!subscription
                        || previous.stream().noneMatch(a -> a.getSource().equals("RULE_FALLBACK"))))
            throw conflict("Historical Subscription fallback is required for recovery");
        Optional<AiClassifier.Result> classified =
                subscription && aiConnection.enabled()
                        ? ai.classify(Collections.unmodifiableMap(normalized))
                        : Optional.empty();
        if (recovery && classified.isEmpty())
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "AI remains unavailable; existing attempts are unchanged");
        String source = classified.isPresent() ? "AI" : subscription ? "RULE_FALLBACK" : "RULE";
        String model = null, outcome;
        List<RuleEvidence> evidence = List.of();
        if (classified.isPresent()) {
            var result = classified.get();
            if (result.modelVersion() == null
                    || result.modelVersion().isBlank()
                    || result.modelVersion().length() > 100)
                throw new ResponseStatusException(
                        HttpStatus.BAD_GATEWAY, "AI returned no valid model version");
            model = result.modelVersion();
            outcome = result.abnormal() ? "ABNORMAL" : "NORMAL";
        } else {
            // Evaluate the already-normalized values using identity mappings; all Rule semantics
            // remain shared.
            var definition = release.definition();
            var bindings =
                    definition.fields().stream()
                            .map(
                                    f ->
                                            new com.fraudguard.configuration.dto.RuleConfiguration
                                                    .Binding(
                                                    f.name(),
                                                    "/" + f.name(),
                                                    com.fraudguard.configuration.dto
                                                            .RuleConfiguration.Transform.IDENTITY,
                                                    null))
                            .toList();
            var internal =
                    new com.fraudguard.configuration.dto.RuleConfiguration(
                            definition.fields(),
                            bindings,
                            definition.csvMapping(),
                            definition.rules());
            var row =
                    evaluator
                            .evaluate(
                                    internal,
                                    new Samples(
                                            0L,
                                            Channel.JSON,
                                            json.valueToTree(List.of(normalized)),
                                            null,
                                            null),
                                    true)
                            .getFirst();
            if (row.error() != null)
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, row.error());
            outcome = row.outcome();
            evidence =
                    row.rules().stream()
                            .filter(r -> r.matched())
                            .map(
                                    r -> {
                                        var rule =
                                                definition.rules().stream()
                                                        .filter(x -> x.id().equals(r.ruleId()))
                                                        .findFirst()
                                                        .orElseThrow();
                                        return new RuleEvidence(
                                                rule.id(),
                                                rule.name(),
                                                rule.description(),
                                                java.util.stream.IntStream.range(
                                                                0, rule.conditions().size())
                                                        .mapToObj(
                                                                index -> {
                                                                    var condition =
                                                                            rule.conditions()
                                                                                    .get(index);
                                                                    boolean sensitive =
                                                                            definition
                                                                                    .fields()
                                                                                    .stream()
                                                                                    .anyMatch(
                                                                                            f ->
                                                                                                    f.name()
                                                                                                                    .equals(
                                                                                                                            condition
                                                                                                                                    .field())
                                                                                                            && f
                                                                                                                    .sensitive());
                                                                    return new ConditionEvidence(
                                                                            condition.field(),
                                                                            condition
                                                                                    .operator()
                                                                                    .name(),
                                                                            sensitive
                                                                                    ? com.fasterxml
                                                                                            .jackson
                                                                                            .databind
                                                                                            .node
                                                                                            .TextNode
                                                                                            .valueOf(
                                                                                                    "[REDACTED]")
                                                                                    : condition
                                                                                            .value(),
                                                                            r.conditions()
                                                                                    .get(index)
                                                                                    .matched());
                                                                })
                                                        .toList());
                                    })
                            .toList();
        }
        String encoded = write(evidence);
        var attempt =
                attempts.saveAndFlush(
                        new DetectionAttempt(
                                workspace,
                                transaction,
                                release.id(),
                                occurredAt,
                                source,
                                outcome,
                                evaluator.version(),
                                model,
                                encoded,
                                clock.instant()));
        if (outcome.equals("ABNORMAL")) {
            var alert =
                    alerts.saveAndFlush(
                            new DetectionAlert(
                                    workspace,
                                    transaction,
                                    attempt.getId(),
                                    source.equals("AI") ? "AI" : "RULE",
                                    encoded,
                                    clock.instant()));
            accounts.list(workspace).stream()
                    .filter(a -> a.enabled() && !a.setupPending() && a.role() == Role.OPERATOR)
                    .forEach(
                            a ->
                                    notifications.publish(
                                            workspace, a.id(), "ALERT_CREATED", alert.getId()));
        }
        audit.record(
                workspace,
                null,
                recovery ? "AI_RECOVERY_PROCESSED" : "DETECTION_PROCESSED",
                attempt.getId());
        return view(attempt);
    }

    public Alerts alerts(UUID actor, UUID session, int page, int size) {
        UUID workspace = reader(actor, session);
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        var result =
                alerts.findByWorkspaceIdOrderByCreatedAtDescIdDesc(
                        workspace, PageRequest.of(page, size));
        return new Alerts(
                result.getContent().stream().map(this::view).toList(),
                page,
                size,
                result.getTotalElements(),
                result.getTotalPages());
    }

    public Alert alert(UUID actor, UUID session, UUID id) {
        return eligibleAlert(reader(actor, session), id);
    }

    public Alert review(
            UUID actor,
            UUID session,
            UUID id,
            AlertReviewRequest request) {
        UUID workspace = reader(actor, session);
        if (auth.resolveSession(actor, session).role() != Role.OPERATOR)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Operator access required");
        var alert =
                alerts.forUpdate(id, workspace)
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "Alert not found"));
        if (!alert.getSource().equals("RULE"))
            throw conflict("Only Rule Alerts support follow-up flags");
        if (alert.getVersion() != request.version().longValue())
            throw conflict("Alert changed; reload");
        if (alert.isFlagged() != request.flagged()) {
            alert.flag(request.flagged());
            alerts.saveAndFlush(alert);
            reviews.save(
                    new AlertReviewEvent(
                            id, actor, alert.getVersion(), alert.isFlagged(), clock.instant()));
            audit.record(workspace, actor, "RULE_ALERT_REVIEWED", id);
        }
        return view(alert);
    }

    public ReviewHistory reviewHistory(UUID actor, UUID session, UUID id, int page, int size) {
        alert(actor, session, id);
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        var result = reviews.findByAlertIdOrderByAlertVersionAsc(id, PageRequest.of(page, size));
        return new ReviewHistory(
                result.stream()
                        .map(
                                e ->
                                        new ReviewEvent(
                                                e.getId(),
                                                e.getActorId(),
                                                e.getAlertVersion(),
                                                e.isFlagged(),
                                                e.getOccurredAt()))
                        .toList(),
                page,
                size,
                result.getTotalElements(),
                result.getTotalPages());
    }

    public Alert eligibleAlert(UUID workspace, UUID id) {
        return alerts.findByIdAndWorkspaceId(id, workspace)
                .map(this::view)
                .orElseThrow(
                        () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Alert not found"));
    }

    public List<Attempt> attempts(UUID workspace, UUID transaction) {
        return attempts
                .findByWorkspaceIdAndTransactionIdOrderByCreatedAtAsc(workspace, transaction)
                .stream()
                .map(this::view)
                .toList();
    }

    public Map<String, Long> counts(UUID workspace) {
        return Map.of(
                "attempts",
                attempts.countByWorkspaceId(workspace),
                "abnormalAttempts",
                attempts.countByWorkspaceIdAndOutcome(workspace, "ABNORMAL"),
                "alerts",
                alerts.countByWorkspaceId(workspace));
    }

    private UUID reader(UUID actor, UUID session) {
        var a = auth.resolveSession(actor, session);
        if (a.mustChangePassword()
                || a.workspaceId() == null
                || !Set.of(Role.OPERATOR, Role.SME_ADMIN).contains(a.role()))
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Enterprise monitoring access required");
        return a.workspaceId();
    }

    private Attempt view(DetectionAttempt a) {
        return new Attempt(
                a.getId(),
                a.getTransactionId(),
                a.getReleaseId(),
                a.getSource(),
                a.getOutcome(),
                a.getEvaluatorVersion(),
                a.getModelVersion(),
                safeEvidence(a.getWorkspaceId(), a.getEvidence()),
                a.getCreatedAt());
    }

    private Alert view(DetectionAlert a) {
        return new Alert(
                a.getId(),
                a.getTransactionId(),
                a.getAttemptId(),
                a.getSource(),
                safeEvidence(a.getWorkspaceId(), a.getEvidence()),
                a.getCreatedAt(),
                a.getVersion(),
                a.isFlagged());
    }

    private List<RuleEvidence> safeEvidence(UUID workspace, String encoded) {
        var evidence = read(encoded);
        if (evidence.isEmpty()) return evidence;
        var sensitive =
                configuration.operational(workspace).definition().fields().stream()
                        .filter(com.fraudguard.configuration.dto.RuleConfiguration.Field::sensitive)
                        .map(com.fraudguard.configuration.dto.RuleConfiguration.Field::name)
                        .collect(java.util.stream.Collectors.toSet());
        return evidence.stream()
                .map(
                        rule ->
                                new RuleEvidence(
                                        rule.id(),
                                        rule.name(),
                                        rule.description(),
                                        rule.conditions().stream()
                                                .map(
                                                        condition ->
                                                                new ConditionEvidence(
                                                                        condition.field(),
                                                                        condition.operator(),
                                                                        sensitive.contains(
                                                                                        condition
                                                                                                .field())
                                                                                ? com.fasterxml
                                                                                        .jackson
                                                                                        .databind
                                                                                        .node
                                                                                        .TextNode
                                                                                        .valueOf(
                                                                                                "[REDACTED]")
                                                                                : condition
                                                                                        .expected(),
                                                                        condition.matched()))
                                                .toList()))
                .toList();
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException("Detection evidence could not be encoded");
        }
    }

    private List<RuleEvidence> read(String value) {
        try {
            return json.readValue(value, new TypeReference<List<RuleEvidence>>() {});
        } catch (Exception e) {
            throw new IllegalStateException("Detection evidence could not be read");
        }
    }

    private ResponseStatusException conflict(String message) {
        return new ResponseStatusException(HttpStatus.CONFLICT, message);
    }
}
