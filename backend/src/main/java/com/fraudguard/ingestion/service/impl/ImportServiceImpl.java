package com.fraudguard.ingestion.service.impl;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.*;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.configuration.service.*;
import com.fraudguard.ingestion.dto.request.IngestionRequests.Csv;
import com.fraudguard.ingestion.dto.response.ImportResponse;
import com.fraudguard.ingestion.dto.response.IngestionResponses.ImportRow;
import com.fraudguard.ingestion.entity.ImportBatch;
import com.fraudguard.ingestion.repository.ImportBatchRepository;
import com.fraudguard.ingestion.service.*;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.*;
import org.springframework.transaction.annotation.*;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.time.*;
import java.util.*;

@Service
@Transactional(propagation = Propagation.NOT_SUPPORTED)
public class ImportServiceImpl implements ImportService {
    private final AuthService auth;
    private final ConfigurationService configuration;
    private final ConfigurationEvaluator evaluator;
    private final IngestionService ingestion;
    private final ImportBatchRepository batches;
    private final ExcelTableReader excel;
    private final ObjectMapper json;
    private final Clock clock;
    private final AuditService audit;
    private final TransactionTemplate tx;

    public ImportServiceImpl(
            AuthService auth,
            ConfigurationService configuration,
            ConfigurationEvaluator evaluator,
            IngestionService ingestion,
            ImportBatchRepository batches,
            ExcelTableReader excel,
            ObjectMapper json,
            Clock clock,
            AuditService audit,
            PlatformTransactionManager manager) {
        this.auth = auth;
        this.configuration = configuration;
        this.evaluator = evaluator;
        this.ingestion = ingestion;
        this.batches = batches;
        this.excel = excel;
        this.json = json;
        this.clock = clock;
        this.audit = audit;
        tx = new TransactionTemplate(manager);
    }

    public ImportResponse csv(UUID actor, UUID session, Csv request) {
        operator(actor, session);
        return process(
                actor,
                session,
                evaluator.csvRows(request.csv()),
                request.idColumn(),
                request.timeColumn());
    }

    public ImportResponse excel(
            UUID actor, UUID session, byte[] bytes, String idColumn, String timeColumn) {
        operator(actor, session);
        return process(actor, session, excel.rows(bytes), idColumn, timeColumn);
    }

    private ImportResponse process(
            UUID actor, UUID session, List<JsonNode> rows, String idColumn, String timeColumn) {
        UUID workspace = operator(actor, session);
        if (idColumn == null
                || idColumn.isBlank()
                || idColumn.length() > 100
                || timeColumn == null
                || timeColumn.isBlank()
                || timeColumn.length() > 100) throw bad("Select identifier and timestamp columns");
        var release = tx.execute(s -> configuration.operational(workspace));
        var columns = new HashSet<String>();
        rows.getFirst().fieldNames().forEachRemaining(columns::add);
        if (!columns.containsAll(List.of(idColumn, timeColumn)))
            throw bad("Identity/timestamp columns are missing");
        var required = new HashSet<String>();
        release.definition().fields().stream()
                .filter(f -> f.required())
                .forEach(f -> required.add(f.name()));
        for (var b : release.definition().csvMapping())
            if (required.contains(b.target())
                    && (!columns.contains(b.source())
                            || (b.otherSource() != null && !columns.contains(b.otherSource()))))
                throw bad("Required configured columns are missing");
        var batch =
                tx.execute(
                        s ->
                                batches.saveAndFlush(
                                        new ImportBatch(
                                                workspace,
                                                actor,
                                                release.id(),
                                                rows.size(),
                                                clock.instant())));
        var results = new ArrayList<ImportRow>();
        try {
            for (int i = 0; i < rows.size(); i++) {
                final int rowNumber = i + 1;
                final JsonNode row = rows.get(i);
                ImportRow result;
                try {
                    String external = row.path(idColumn).asText();
                    Instant time = Instant.parse(row.path(timeColumn).asText());
                    result =
                            tx.execute(
                                    s -> {
                                        var accepted =
                                                ingestion.importRow(
                                                        actor,
                                                        session,
                                                        release.id(),
                                                        external,
                                                        time,
                                                        row);
                                        var item =
                                                new ImportRow(
                                                        rowNumber,
                                                        accepted.status(),
                                                        accepted.id(),
                                                        null);
                                        var completed = new ArrayList<>(results);
                                        completed.add(item);
                                        progress(
                                                batch.getId(),
                                                workspace,
                                                completed,
                                                completed.size() == rows.size());
                                        return item;
                                    });
                } catch (DateTimeException e) {
                    result =
                            new ImportRow(
                                    rowNumber, "INVALID", null, "Invalid transaction timestamp");
                } catch (ResponseStatusException e) {
                    if (e.getStatusCode().value() == 401
                            || e.getStatusCode().value() == 403
                            || e.getStatusCode().is5xxServerError()) throw e;
                    result =
                            new ImportRow(
                                    rowNumber,
                                    e.getStatusCode().value() == 409 ? "CONFLICT" : "INVALID",
                                    null,
                                    "Row did not satisfy the transaction contract");
                }
                results.add(result);
                if (result.transactionId() == null) {
                    var completed = List.copyOf(results);
                    tx.executeWithoutResult(
                            s ->
                                    progress(
                                            batch.getId(),
                                            workspace,
                                            completed,
                                            completed.size() == rows.size()));
                }
            }
            tx.executeWithoutResult(
                    s -> audit.record(workspace, actor, "IMPORT_COMPLETED", batch.getId()));
            return get(actor, session, batch.getId());
        } catch (RuntimeException failure) {
            try {
                tx.executeWithoutResult(
                        s -> {
                            var failed =
                                    batches.findByIdAndWorkspaceId(batch.getId(), workspace)
                                            .orElseThrow();
                            failed.fail(clock.instant());
                            batches.saveAndFlush(failed);
                            audit.record(workspace, actor, "IMPORT_FAILED", batch.getId());
                        });
            } catch (RuntimeException metadataFailure) {
                failure.addSuppressed(metadataFailure);
            }
            throw failure;
        }
    }

    private void progress(UUID id, UUID workspace, List<ImportRow> results, boolean complete) {
        var batch = batches.findByIdAndWorkspaceId(id, workspace).orElseThrow();
        int accepted = (int) results.stream().filter(r -> r.status().equals("PROCESSED")).count(),
                duplicates =
                        (int) results.stream().filter(r -> r.status().equals("DUPLICATE")).count();
        batch.progress(
                accepted,
                duplicates,
                results.size() - accepted - duplicates,
                write(results),
                complete ? clock.instant() : null);
        batches.saveAndFlush(batch);
    }

    public ImportResponse get(UUID actor, UUID session, UUID id) {
        UUID workspace = operator(actor, session);
        return view(
                batches.findByIdAndWorkspaceId(id, workspace)
                        .orElseThrow(
                                () ->
                                        new ResponseStatusException(
                                                HttpStatus.NOT_FOUND, "Import not found")));
    }

    public List<ImportResponse> list(UUID actor, UUID session, int page, int size) {
        UUID workspace = operator(actor, session);
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE)
            throw bad("Invalid pagination");
        return batches
                .findByWorkspaceIdOrderByCreatedAtDescIdDesc(workspace, PageRequest.of(page, size))
                .getContent()
                .stream()
                .map(this::view)
                .toList();
    }

    private UUID operator(UUID actor, UUID session) {
        var a = auth.resolveSession(actor, session);
        if (a.mustChangePassword() || a.workspaceId() == null || a.role() != Role.OPERATOR)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Enterprise Operator required");
        return a.workspaceId();
    }

    private ImportResponse view(ImportBatch b) {
        try {
            return new ImportResponse(
                    b.getId(),
                    b.getReleaseId(),
                    b.getStatus(),
                    b.getTotal(),
                    b.getAccepted(),
                    b.getDuplicates(),
                    b.getErrors(),
                    json.readValue(b.getResults(), new TypeReference<List<ImportRow>>() {}),
                    b.getCreatedAt(),
                    b.getCompletedAt());
        } catch (Exception e) {
            throw new IllegalStateException("Import results could not be read");
        }
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException("Import results could not be encoded");
        }
    }

    private ResponseStatusException bad(String message) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, message);
    }
}
