package com.fraudguard.ingestion.service.impl;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.*;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.auth.dto.response.*;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.configuration.dto.RuleConfiguration.Channel;
import com.fraudguard.configuration.dto.request.ConfigurationRequests.Samples;
import com.fraudguard.configuration.dto.response.ConfigurationResponses.Release;
import com.fraudguard.configuration.service.*;
import com.fraudguard.detection.service.DetectionService;
import com.fraudguard.ingestion.dto.request.IngestionRequests;
import com.fraudguard.ingestion.dto.response.IngestionResponses.*;
import com.fraudguard.ingestion.entity.*;
import com.fraudguard.ingestion.repository.*;
import com.fraudguard.ingestion.repository.ImportBatchRepository;
import com.fraudguard.ingestion.service.IngestionService;
import com.fraudguard.integration.storage.service.PayloadProtector;
import com.fraudguard.investigation.service.InvestigationService;
import com.fraudguard.member.service.PersonnelService;
import com.fraudguard.workspace.service.WorkspaceService;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.*;
import java.util.*;

@Service
@Transactional
public class IngestionServiceImpl implements IngestionService {
    public Map<String, Long> periodCounts(
            UUID workspace, java.time.Instant from, java.time.Instant to) {
        return Map.of("acceptedTransactions", transactions.countPeriod(workspace, from, to));
    }

    private final ImportBatchRepository imports;

    public Map<String, Long> operationalCounts(java.time.Instant from, java.time.Instant to) {
        return Map.of(
                "failedImports",
                imports.operationalCount("FAILED", from, to),
                "processingImports",
                imports.operationalCount("PROCESSING", from, to),
                "completedImports",
                imports.operationalCount("COMPLETED", from, to));
    }

    private final AuthService auth;
    private final WorkspaceService workspaces;
    private final ConfigurationService configuration;
    private final ConfigurationEvaluator evaluator;
    private final DetectionService detection;
    private final PersonnelService personnel;
    private final PayloadProtector protector;
    private final IngestionKeyRepository keys;
    private final IngestedTransactionRepository transactions;
    private final IngestionEventRepository events;
    private final ObjectMapper json;
    private final Clock clock;
    private final InvestigationService investigation;
    private final AuditService audit;

    public IngestionServiceImpl(
            ImportBatchRepository imports,
            AuthService auth,
            WorkspaceService workspaces,
            ConfigurationService configuration,
            ConfigurationEvaluator evaluator,
            DetectionService detection,
            PersonnelService personnel,
            PayloadProtector protector,
            IngestionKeyRepository keys,
            IngestedTransactionRepository transactions,
            IngestionEventRepository events,
            ObjectMapper json,
            Clock clock,
            InvestigationService investigation,
            AuditService audit) {
        this.auth = auth;
        this.imports = imports;
        this.workspaces = workspaces;
        this.configuration = configuration;
        this.evaluator = evaluator;
        this.detection = detection;
        this.personnel = personnel;
        this.protector = protector;
        this.keys = keys;
        this.transactions = transactions;
        this.events = events;
        this.json = json.copy().enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);
        this.clock = clock;
        this.investigation = investigation;
        this.audit = audit;
    }

    public UUID authenticate(String value) {
        if (value == null || !value.matches("fg_[A-Za-z0-9_-]{43}"))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid submission key");
        return keys.activeWorkspace(hash(value))
                .orElseThrow(
                        () ->
                                new ResponseStatusException(
                                        HttpStatus.UNAUTHORIZED, "Invalid submission key"));
    }

    public IssuedKey issue(
            UUID actor, UUID session, UUID workspace, IngestionRequests.Key request) {
        workspaces.requireConfigurationAccess(actor, session, workspace, true);
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        String secret = "fg_" + Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        var k =
                keys.saveAndFlush(
                        new IngestionKey(
                                workspace,
                                request.label().strip(),
                                hash(secret),
                                actor,
                                clock.instant()));
        event(workspace, null, actor, "KEY_ISSUED", List.of());
        return new IssuedKey(view(k), secret);
    }

    public List<Key> keys(UUID actor, UUID session, UUID workspace) {
        workspaces.requireConfigurationAccess(actor, session, workspace, false);
        return keys.findByWorkspaceIdOrderByIssuedAtDesc(workspace).stream()
                .map(this::view)
                .toList();
    }

    public void revoke(UUID actor, UUID session, UUID workspace, UUID id) {
        workspaces.requireConfigurationAccess(actor, session, workspace, true);
        var k = keys.findByIdAndWorkspaceId(id, workspace).orElseThrow(this::missing);
        k.revoke(actor, clock.instant());
        keys.saveAndFlush(k);
        event(workspace, null, actor, "KEY_REVOKED", List.of());
    }

    public Receipt submit(String secret, IngestionRequests.Submit request) {
        return processSubmission(authenticate(secret), secret, request);
    }

    public Receipt submitMerchant(UUID workspace, IngestionRequests.Submit request) {
        return processSubmission(workspace, null, request);
    }

    private Receipt processSubmission(UUID workspace, String secret, IngestionRequests.Submit request) {
        var release = configuration.operational(workspace);
        if (secret != null) key(secret);
        if (request.transactionId() == null
                || request.transactionId().isBlank()
                || request.transactionId().length() > 128
                || request.occurredAt() == null
                || request.payload() == null
                || !request.payload().isObject())
            throw bad("Provide transactionId, occurredAt and an object payload");
        Instant occurredAt = request.occurredAt().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        // Retries of an existing identity use its original mapping, including after cutover.
        var previous =
                transactions.findByWorkspaceIdAndExternalIdHash(
                        workspace,
                        protector.identity(workspace.toString(), request.transactionId()));
        if (previous.isPresent())
            release = configuration.retained(workspace, previous.get().getReleaseId());
        var row =
                evaluator
                        .evaluateForProcessing(
                                release.definition(),
                                new Samples(
                                        0L,
                                        Channel.JSON,
                                        json.valueToTree(List.of(request.payload())),
                                        null,
                                        null),
                                false)
                        .getFirst();
        if (row.error() != null) throw bad(row.error());
        return accept(
                workspace,
                null,
                request.transactionId(),
                occurredAt,
                row.normalized(),
                release,
                "JSON");
    }

    public Receipt importRow(
            UUID actor,
            UUID session,
            UUID expectedRelease,
            String externalId,
            Instant time,
            JsonNode source) {
        UUID workspace = operator(actor, session);
        configuration.operational(workspace);
        var release = configuration.retained(workspace, expectedRelease);
        if (externalId == null || externalId.isBlank() || externalId.length() > 128 || time == null)
            throw bad("Invalid transaction identity/time");
        var definition = release.definition();
        var bindings =
                definition.csvMapping().stream()
                        .map(
                                b ->
                                        new com.fraudguard.configuration.dto.RuleConfiguration
                                                .Binding(
                                                b.target(),
                                                pointer(b.source()),
                                                b.transform(),
                                                b.otherSource() == null
                                                        ? null
                                                        : pointer(b.otherSource())))
                        .toList();
        var mapped =
                new com.fraudguard.configuration.dto.RuleConfiguration(
                        definition.fields(), bindings, definition.csvMapping(), definition.rules());
        var row =
                evaluator
                        .evaluateForProcessing(
                                mapped,
                                new Samples(
                                        0L,
                                        Channel.JSON,
                                        json.valueToTree(List.of(source)),
                                        null,
                                        null),
                                false)
                        .getFirst();
        if (row.error() != null) throw bad(row.error());
        return accept(
                workspace,
                actor,
                externalId,
                time.truncatedTo(java.time.temporal.ChronoUnit.MICROS),
                row.normalized(),
                release,
                "FILE");
    }

    private String pointer(String header) {
        return "/" + header.replace("~", "~0").replace("/", "~1");
    }

    private Receipt accept(
            UUID workspace,
            UUID actor,
            String externalId,
            Instant occurredAt,
            Map<String, Object> normalized,
            Release release,
            String channel) {
        String identity = protector.identity(workspace.toString(), externalId);
        var existing = transactions.findByWorkspaceIdAndExternalIdHash(workspace, identity);
        if (existing.isPresent()) {
            var previous = existing.get();
            if (!previous.getOccurredAt().equals(occurredAt)
                    || !canonical(read(previous)).equals(canonical(normalized)))
                throw new ResponseStatusException(
                        HttpStatus.CONFLICT,
                        "Transaction ID already has different normalized content");
            event(workspace, previous.getId(), actor, "DUPLICATE_SUBMISSION", List.of());
            var attempts = detection.attempts(workspace, previous.getId());
            return new Receipt(
                    previous.getId(),
                    "DUPLICATE",
                    true,
                    attempts.isEmpty() ? null : attempts.getFirst());
        }
        UUID id = UUID.randomUUID();
        String encrypted = protector.encrypt(context(workspace, id), write(normalized));
        transactions.saveAndFlush(
                new IngestedTransaction(
                        id,
                        workspace,
                        identity,
                        occurredAt,
                        channel,
                        release.id(),
                        encrypted,
                        clock.instant()));
        var attempt = detection.process(workspace, id, occurredAt, release, normalized, false);
        event(workspace, id, actor, "TRANSACTION_ACCEPTED", List.of());
        return new Receipt(id, "PROCESSED", false, attempt);
    }

    public Transactions list(UUID actor, UUID session, int page, int size) {
        UUID workspace = operator(actor, session);
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE)
            throw bad("Invalid pagination");
        var result =
                transactions.findByWorkspaceIdOrderByAcceptedAtDescIdDesc(
                        workspace, PageRequest.of(page, size));
        var active = configuration.operational(workspace);
        return new Transactions(
                result.getContent().stream().map(t -> view(t, active)).toList(),
                page,
                size,
                result.getTotalElements(),
                result.getTotalPages());
    }

    public Transaction get(UUID actor, UUID session, UUID id) {
        UUID workspace = operator(actor, session);
        return view(find(workspace, id), configuration.operational(workspace));
    }

    public Map<String, Object> reveal(
            UUID actor, UUID session, UUID id, IngestionRequests.Reveal request) {
        UUID workspace = operator(actor, session);
        var t = find(workspace, id);
        var release = configuration.operational(workspace);
        Set<String> permitted = personnel.permittedFields(actor, session, workspace);
        if (!permitted.containsAll(request.fields()))
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Explicit field permission required");
        var sensitive = sensitiveFields(find(workspace, id), release);
        if (!sensitive.containsAll(request.fields())) throw bad("Select declared sensitive fields");
        var values = read(t);
        Map<String, Object> result = new LinkedHashMap<>();
        request.fields().forEach(f -> result.put(f, values.get(f)));
        event(workspace, id, actor, "SENSITIVE_FIELDS_VIEWED", request.fields());
        return result;
    }

    public Receipt recover(UUID actor, UUID session, UUID id) {
        UUID workspace = operator(actor, session);
        configuration.operational(workspace);
        var t = find(workspace, id);
        var release = configuration.retained(workspace, t.getReleaseId());
        var attempt = detection.process(workspace, id, t.getOccurredAt(), release, read(t), true);
        event(workspace, id, actor, "AI_RECOVERY", List.of());
        return new Receipt(id, "RECOVERED", false, attempt);
    }

    public Transaction getForCase(UUID actor, UUID session, UUID caseId, UUID id) {
        var a = auth.resolveSession(actor, session);
        investigation.requireTransactionAccess(actor, session, a.workspaceId(), caseId, id);
        return view(find(a.workspaceId(), id), configuration.operational(a.workspaceId()));
    }

    public Map<String, Object> revealForCase(
            UUID actor, UUID session, UUID caseId, UUID id, IngestionRequests.Reveal request) {
        var a = auth.resolveSession(actor, session);
        investigation.requireTransactionAccess(actor, session, a.workspaceId(), caseId, id);
        var permitted = personnel.permittedFields(actor, session, a.workspaceId());
        if (!permitted.containsAll(request.fields()))
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Explicit field permission required");
        var release = configuration.operational(a.workspaceId());
        var sensitive = sensitiveFields(find(a.workspaceId(), id), release);
        if (!sensitive.containsAll(request.fields())) throw bad("Select declared sensitive fields");
        var values = read(find(a.workspaceId(), id));
        Map<String, Object> result = new LinkedHashMap<>();
        request.fields().forEach(f -> result.put(f, values.get(f)));
        event(a.workspaceId(), id, actor, "SENSITIVE_FIELDS_VIEWED", request.fields());
        return result;
    }

    public long count(UUID workspace) {
        return transactions.countByWorkspaceId(workspace);
    }

    private UUID operator(UUID actor, UUID session) {
        var a = auth.resolveSession(actor, session);
        if (a.mustChangePassword() || a.workspaceId() == null || a.role() != Role.OPERATOR)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Enterprise Operator required");
        return a.workspaceId();
    }

    private IngestionKey key(String value) {
        if (value == null || !value.matches("fg_[A-Za-z0-9_-]{43}"))
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid submission key");
        return keys.findByKeyHash(hash(value))
                .filter(k -> k.getRevokedAt() == null)
                .orElseThrow(
                        () ->
                                new ResponseStatusException(
                                        HttpStatus.UNAUTHORIZED, "Invalid submission key"));
    }

    private IngestedTransaction find(UUID workspace, UUID id) {
        return transactions.findByIdAndWorkspaceId(id, workspace).orElseThrow(this::missing);
    }

    private Transaction view(IngestedTransaction t, Release release) {
        var values = new LinkedHashMap<>(read(t));
        sensitiveFields(t, release)
                .forEach(
                        name -> {
                            if (values.containsKey(name)) values.put(name, "[REDACTED]");
                        });
        return new Transaction(
                t.getId(),
                t.getOccurredAt(),
                t.getAcceptedAt(),
                t.getChannel(),
                t.getReleaseId(),
                values,
                detection.attempts(t.getWorkspaceId(), t.getId()));
    }

    private Set<String> sensitiveFields(IngestedTransaction transaction, Release current) {
        var original =
                configuration.retained(transaction.getWorkspaceId(), transaction.getReleaseId());
        Set<String> sensitive = new HashSet<>();
        java.util.stream.Stream.concat(
                        original.definition().fields().stream(),
                        current.definition().fields().stream())
                .filter(f -> f.sensitive())
                .forEach(f -> sensitive.add(f.name()));
        return sensitive;
    }

    private Key view(IngestionKey k) {
        return new Key(k.getId(), k.getLabel(), k.getIssuedAt(), k.getRevokedAt());
    }

    private String context(UUID workspace, UUID id) {
        return workspace + ":" + id;
    }

    private Map<String, Object> read(IngestedTransaction t) {
        try {
            return json.readerFor(new TypeReference<Map<String, Object>>() {})
                    .with(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
                    .readValue(
                            protector.decrypt(
                                    context(t.getWorkspaceId(), t.getId()),
                                    t.getProtectedValues()));
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Protected transaction could not be read");
        }
    }

    private String canonical(Map<String, Object> value) {
        var sorted = new TreeMap<String, Object>();
        value.forEach(
                (k, v) ->
                        sorted.put(
                                k,
                                v instanceof Number
                                        ? new BigDecimal(v.toString())
                                                .stripTrailingZeros()
                                                .toPlainString()
                                        : v instanceof Instant ? v.toString() : v));
        return write(sorted);
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException("Transaction could not be encoded");
        }
    }

    private String hash(String value) {
        try {
            return HexFormat.of()
                    .formatHex(
                            MessageDigest.getInstance("SHA-256")
                                    .digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private void event(
            UUID workspace,
            UUID transaction,
            UUID actor,
            String action,
            Collection<String> fields) {
        events.save(
                new IngestionEvent(
                        workspace, transaction, actor, action, write(fields), clock.instant()));
        audit.record(workspace, actor, action, transaction);
    }

    private ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Record not found");
    }

    private ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
