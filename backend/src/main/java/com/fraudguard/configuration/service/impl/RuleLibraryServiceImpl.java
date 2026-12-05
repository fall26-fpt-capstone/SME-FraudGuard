package com.fraudguard.configuration.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.configuration.dto.RuleConfiguration;
import com.fraudguard.configuration.dto.request.RuleLibraryRequest;
import com.fraudguard.configuration.dto.response.RuleLibraryResponse;
import com.fraudguard.configuration.entity.RuleLibraryEntry;
import com.fraudguard.configuration.repository.RuleLibraryRepository;
import com.fraudguard.configuration.service.*;
import com.fraudguard.workspace.service.WorkspaceService;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.*;

@Service
@Transactional
public class RuleLibraryServiceImpl implements RuleLibraryService {
    private final WorkspaceService workspaces;
    private final ConfigurationService configuration;
    private final ConfigurationEvaluator evaluator;
    private final RuleLibraryRepository rules;
    private final ObjectMapper json;
    private final AuditService audit;
    private final Clock clock;

    public RuleLibraryServiceImpl(
            WorkspaceService workspaces,
            ConfigurationService configuration,
            ConfigurationEvaluator evaluator,
            RuleLibraryRepository rules,
            ObjectMapper json,
            AuditService audit,
            Clock clock) {
        this.workspaces = workspaces;
        this.configuration = configuration;
        this.evaluator = evaluator;
        this.rules = rules;
        this.json = json;
        this.audit = audit;
        this.clock = clock;
    }

    public RuleLibraryResponse create(
            UUID actor, UUID session, UUID workspace, RuleLibraryRequest request) {
        workspaces.requireConfigurationAccess(actor, session, workspace, true);
        if (request.version() != null) throw conflict();
        validate(actor, session, workspace, request);
        var rule =
                rules.saveAndFlush(
                        new RuleLibraryEntry(
                                workspace,
                                request.rule().id(),
                                write(request.rule()),
                                actor,
                                clock.instant()));
        audit.record(workspace, actor, "RULE_LIBRARY_CREATED", rule.getId());
        return view(rule);
    }

    public RuleLibraryResponse update(
            UUID actor, UUID session, UUID workspace, UUID id, RuleLibraryRequest request) {
        workspaces.requireConfigurationAccess(actor, session, workspace, true);
        var rule = find(workspace, id);
        if (request.version() == null
                || rule.getVersion().longValue() != request.version().longValue()) throw conflict();
        if (!rule.getRuleCode().equals(request.rule().id()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rule code is immutable");
        validate(actor, session, workspace, request);
        rule.update(write(request.rule()), actor, clock.instant());
        rules.saveAndFlush(rule);
        audit.record(workspace, actor, "RULE_LIBRARY_UPDATED", id);
        return view(rule);
    }

    public RuleLibraryResponse get(UUID actor, UUID session, UUID workspace, UUID id) {
        workspaces.requireConfigurationAccess(actor, session, workspace, false);
        return view(find(workspace, id));
    }

    public List<RuleLibraryResponse> list(
            UUID actor, UUID session, UUID workspace, int page, int size) {
        workspaces.requireConfigurationAccess(actor, session, workspace, false);
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        return rules
                .findByWorkspaceIdAndDeletedFalseOrderByUpdatedAtDescIdDesc(
                        workspace, PageRequest.of(page, size))
                .getContent()
                .stream()
                .map(this::view)
                .toList();
    }

    public void delete(UUID actor, UUID session, UUID workspace, UUID id, long version) {
        workspaces.requireConfigurationAccess(actor, session, workspace, true);
        var rule = find(workspace, id);
        if (rule.getVersion() != version) throw conflict();
        rule.delete(actor, clock.instant());
        rules.saveAndFlush(rule);
        audit.record(workspace, actor, "RULE_LIBRARY_DELETED", id);
    }

    private void validate(UUID actor, UUID session, UUID workspace, RuleLibraryRequest request) {
        var definition = configuration.get(actor, session, workspace).definition();
        var rule = request.rule();
        var enabled =
                new RuleConfiguration.Rule(
                        rule.id(),
                        rule.name(),
                        rule.description(),
                        true,
                        rule.logic(),
                        rule.conditions());
        evaluator.validate(
                new RuleConfiguration(
                        definition.fields(),
                        definition.jsonMapping(),
                        definition.csvMapping(),
                        List.of(enabled)));
    }

    private RuleLibraryEntry find(UUID workspace, UUID id) {
        return rules.findByIdAndWorkspaceId(id, workspace)
                .filter(r -> !r.isDeleted())
                .orElseThrow(
                        () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rule not found"));
    }

    private RuleLibraryResponse view(RuleLibraryEntry r) {
        try {
            return new RuleLibraryResponse(
                    r.getId(),
                    r.getVersion(),
                    json.readValue(r.getDefinition(), RuleConfiguration.Rule.class),
                    r.isDeleted(),
                    r.getUpdatedBy(),
                    r.getUpdatedAt());
        } catch (Exception e) {
            throw new IllegalStateException("Rule could not be read");
        }
    }

    private String write(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (Exception e) {
            throw new IllegalStateException("Rule could not be encoded");
        }
    }

    private ResponseStatusException conflict() {
        return new ResponseStatusException(HttpStatus.CONFLICT, "Rule version changed; reload");
    }
}
