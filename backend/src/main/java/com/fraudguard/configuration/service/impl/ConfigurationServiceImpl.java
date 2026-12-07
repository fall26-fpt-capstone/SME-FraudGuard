package com.fraudguard.configuration.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fraudguard.configuration.dto.RuleConfiguration;
import com.fraudguard.configuration.dto.RuleConfiguration.Channel;
import com.fraudguard.configuration.dto.request.ConfigurationRequests.*;
import com.fraudguard.configuration.dto.response.ConfigurationResponses.*;
import com.fraudguard.configuration.entity.*;
import com.fraudguard.configuration.repository.*;
import com.fraudguard.configuration.service.*;
import com.fraudguard.workspace.service.WorkspaceService;
import com.fraudguard.workspace.service.HandoverService;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.util.*;

@Service @Transactional
public class ConfigurationServiceImpl implements ConfigurationService {
    private final OperatingConfigurationRepository operating;
    private final ConfigurationApplicationRepository applications;
    private final WorkspaceService workspaces;
    private final HandoverService handover;
    private final ConfigurationDraftRepository drafts;
    private final ConfigurationTestRepository tests;
    private final ConfigurationReleaseRepository releases;
    private final ConfigurationEventRepository events;
    private final ConfigurationEvaluator evaluator;
    private final ObjectMapper json;
    public ConfigurationServiceImpl(WorkspaceService workspaces, ConfigurationDraftRepository drafts,
            ConfigurationTestRepository tests, ConfigurationReleaseRepository releases,
            ConfigurationEventRepository events, ConfigurationEvaluator evaluator, ObjectMapper json, HandoverService handover, OperatingConfigurationRepository operating, ConfigurationApplicationRepository applications) {
        this.workspaces=workspaces; this.drafts=drafts; this.tests=tests; this.releases=releases;
        this.events=events; this.evaluator=evaluator; this.json=json;
        this.handover=handover; this.operating=operating; this.applications=applications;
    }

    public Draft get(UUID actor, UUID session, UUID workspace) {
        access(actor,session,workspace,false);
        return draftResponse(draft(workspace));
    }
    public Release operational(UUID workspace) {
        var state=handover.lockForVerifiedPayment(workspace);
        if(state.activatedAt()==null || state.acceptedReleaseId()==null)throw conflict("Enterprise must be activated before accepting transactions");
        UUID id=operating.findById(workspace).map(OperatingConfiguration::getReleaseId).orElse(state.acceptedReleaseId());
        return releaseResponse(findRelease(workspace,id));
    }
    public Release retained(UUID workspace,UUID id) {
        var state=handover.lockForVerifiedPayment(workspace);
        if(state.activatedAt()==null)throw conflict("Enterprise must be activated");
        if(!id.equals(state.acceptedReleaseId()) && !applications.existsByWorkspaceIdAndReleaseIdAndStatus(workspace,id,"APPLIED"))
            throw conflict("Release was not accepted for production");
        return releaseResponse(findRelease(workspace,id));
    }
    public Draft save(UUID actor, UUID session, UUID workspace, Save request) {
        access(actor,session,workspace,true);
        long spec=workspaces.specification(actor,session,workspace).version();
        evaluator.validate(request.definition());
        String definition=write(request.definition());
        if (definition.length()>262144) throw bad("Configuration exceeds the technical size limit");
        var draft=drafts.findById(workspace).orElse(null);
        if (draft==null) {
            if (request.version()!=null) throw conflict("No draft exists; omit version when creating");
            draft=new ConfigurationDraft(workspace,spec,definition);
        } else {
            requireVersion(draft,request.version());
            draft.update(spec,definition);
        }
        drafts.saveAndFlush(draft);
        handover.configurationSaved(actor,session,workspace,draft.getVersion(),spec);
        event(workspace,actor,"DRAFT_SAVED",draft.getVersion().toString());
        return draftResponse(draft);
    }
    public Preview preview(UUID actor, UUID session, UUID workspace, Samples request) {
        access(actor,session,workspace,true);
        var draft=checkedDraft(actor,session,workspace,request.version());
        return new Preview(request.channel(),evaluator.evaluate(definition(draft),request,false));
    }
    public Test test(UUID actor, UUID session, UUID workspace, Samples request) {
        access(actor,session,workspace,true);
        var draft=checkedDraft(actor,session,workspace,request.version());
        var definition=definition(draft);
        var rows=evaluator.evaluate(definition,request,true);
        int errors=(int)rows.stream().filter(r -> r.error()!=null).count();
        int abnormal=(int)rows.stream().filter(r -> r.outcome().equals("ABNORMAL")).count();
        int labeled=0, mismatches=0;
        if (request.expected()!=null) for (int i=0;i<rows.size();i++) {
            Expected expected=request.expected().get(i);
            if (expected!=null) { labeled++; if (!expected.name().equals(rows.get(i).outcome())) mismatches++; }
        }
        boolean covered=definition.rules().stream().filter(RuleConfiguration.Rule::enabled).allMatch(rule ->
                rows.stream().flatMap(row -> row.rules().stream()).anyMatch(r -> r.ruleId().equals(rule.id()) && r.matched())
                && rows.stream().flatMap(row -> row.rules().stream()).anyMatch(r -> r.ruleId().equals(rule.id()) && !r.matched()));
        var receipt=new Receipt(UUID.randomUUID(),workspace,draft.getVersion(),draft.getSpecificationVersion(),
                request.channel(),evaluator.version(),rows.size(),errors,abnormal,labeled,mismatches,
                errors==0 && mismatches==0 && covered,actor,Instant.now());
        tests.save(new ConfigurationTest(receipt.id(),workspace,write(receipt)));
        event(workspace,actor,"TEST_COMPLETED",receipt.id().toString());
        return new Test(receipt,rows);
    }
    public Receipt receipt(UUID actor, UUID session, UUID workspace, UUID test) {
        access(actor,session,workspace,false);
        return receipt(workspace,test);
    }
    public ReceiptPage receipts(UUID actor, UUID session, UUID workspace, int page, int size) {
        access(actor,session,workspace,false);
        if (page<0 || size<1 || size>100 || (long)page*size>Integer.MAX_VALUE) throw bad("Invalid pagination");
        var result=tests.findByWorkspaceIdOrderByCreatedAtDescIdDesc(workspace,PageRequest.of(page,size));
        return new ReceiptPage(result.getContent().stream().map(t -> read(t.getReceipt(),Receipt.class)).toList(),
                page,size,result.getTotalElements(),result.getTotalPages());
    }
    public Release publish(UUID actor, UUID session, UUID workspace, Publish request) {
        access(actor,session,workspace,true);
        if (!request.approved()) throw bad("Explicit review approval is required");
        var draft=checkedDraft(actor,session,workspace,request.version());
        var previous=releases.findByWorkspaceIdAndDraftVersion(workspace,draft.getVersion());
        if (previous.isPresent()) {
            Release existing=releaseResponse(previous.get());
            if (existing.jsonTestId().equals(request.jsonTestId()) && existing.csvTestId().equals(request.csvTestId())
                    && existing.reviewNote().equals(request.reviewNote().strip())) return existing;
            throw conflict("This draft revision was already published");
        }
        checkedReceipt(workspace,request.jsonTestId(),draft,Channel.JSON);
        checkedReceipt(workspace,request.csvTestId(),draft,Channel.CSV);
        long number=releases.findFirstByWorkspaceIdOrderByNumberDesc(workspace).map(r -> r.getNumber()+1).orElse(1L);
        Release snapshot=new Release(UUID.randomUUID(),workspace,number,draft.getVersion(),draft.getSpecificationVersion(),
                evaluator.version(),definition(draft),request.jsonTestId(),request.csvTestId(),request.reviewNote().strip(),
                actor,Instant.now(),null,null,null);
        releases.saveAndFlush(new ConfigurationRelease(snapshot.id(),workspace,number,draft.getVersion(),write(snapshot)));
        event(workspace,actor,"RELEASE_PUBLISHED",snapshot.id().toString());
        return snapshot;
    }
    public ReleasePage releases(UUID actor, UUID session, UUID workspace, int page, int size) {
        access(actor,session,workspace,false);
        if (page<0 || size<1 || size>100 || (long)page*size>Integer.MAX_VALUE) throw bad("Invalid pagination");
        var result=releases.findByWorkspaceIdOrderByNumberDesc(workspace,PageRequest.of(page,size));
        return new ReleasePage(result.getContent().stream().map(this::releaseResponse).toList(),page,size,
                result.getTotalElements(),result.getTotalPages());
    }
    public Release release(UUID actor, UUID session, UUID workspace, UUID release) {
        access(actor,session,workspace,false);
        return releaseResponse(findRelease(workspace,release));
    }
    public Release ready(UUID actor, UUID session, UUID workspace, UUID release, Ready request) {
        access(actor,session,workspace,true);
        if (!request.reviewed()) throw bad("Explicit technical readiness review is required");
        var entity=findRelease(workspace,release);
        var snapshot=releaseResponse(entity);
        checkedDraft(actor,session,workspace,snapshot.draftVersion());
        if (snapshot.specificationVersion()!=workspaces.specification(actor,session,workspace).version()
                || !snapshot.evaluatorVersion().equals(evaluator.version())) throw conflict("Release requires a fresh review and test");
        if (entity.getReadinessAt()!=null) {
            if (entity.getConfirmationReference().equals(request.confirmationReference().strip())) {
                handover.readinessRecorded(actor,session,workspace,release,snapshot.draftVersion(),snapshot.specificationVersion());
                return snapshot;
            }
            throw conflict("Readiness evidence is already recorded");
        }
        entity.ready(actor,request.confirmationReference().strip());
        releases.saveAndFlush(entity);
        handover.readinessRecorded(actor,session,workspace,release,snapshot.draftVersion(),snapshot.specificationVersion());
        event(workspace,actor,"TECHNICALLY_READY",release.toString());
        return releaseResponse(entity);
    }

    private void access(UUID actor,UUID session,UUID workspace,boolean write) {
        // Workspace's lock serializes draft/test/release changes with assignment revocation.
        workspaces.requireConfigurationAccess(actor,session,workspace,write);
    }
    private ConfigurationDraft draft(UUID workspace) {
        return drafts.findById(workspace).orElseThrow(() -> missing("Configuration draft not found"));
    }
    private ConfigurationDraft checkedDraft(UUID actor,UUID session,UUID workspace,Long version) {
        var draft=draft(workspace); requireVersion(draft,version);
        if (draft.getSpecificationVersion()!=workspaces.specification(actor,session,workspace).version()) {
            throw conflict("Specification changed; save the draft and retest both channels");
        }
        return draft;
    }
    private void requireVersion(ConfigurationDraft draft,Long expected) {
        if (expected==null || !draft.getVersion().equals(expected)) throw conflict("Draft changed; reload before continuing");
    }
    private Receipt receipt(UUID workspace,UUID id) {
        return read(tests.findByIdAndWorkspaceId(id,workspace).orElseThrow(() -> missing("Test receipt not found")).getReceipt(),Receipt.class);
    }
    private void checkedReceipt(UUID workspace,UUID id,ConfigurationDraft draft,Channel channel) {
        var test=receipt(workspace,id);
        if (!test.passed() || test.channel()!=channel || test.draftVersion()!=draft.getVersion()
                || test.specificationVersion()!=draft.getSpecificationVersion() || !test.evaluatorVersion().equals(evaluator.version())) {
            throw conflict("A passing test for each channel and the current draft is required");
        }
    }
    private ConfigurationRelease findRelease(UUID workspace,UUID id) {
        return releases.findByIdAndWorkspaceId(id,workspace).orElseThrow(() -> missing("Release not found"));
    }
    private RuleConfiguration definition(ConfigurationDraft draft) { return read(draft.getDefinition(),RuleConfiguration.class); }
    private Draft draftResponse(ConfigurationDraft draft) {
        return new Draft(draft.getWorkspaceId(),draft.getVersion(),draft.getSpecificationVersion(),definition(draft),draft.getUpdatedAt());
    }
    private Release releaseResponse(ConfigurationRelease release) {
        var r=read(release.getSnapshot(),Release.class);
        return new Release(r.id(),r.workspaceId(),r.number(),r.draftVersion(),r.specificationVersion(),r.evaluatorVersion(),
                r.definition(),r.jsonTestId(),r.csvTestId(),r.reviewNote(),r.publishedBy(),r.publishedAt(),
                release.getReadinessBy(),release.getReadinessAt(),release.getConfirmationReference());
    }
    private String write(Object value) {
        try { return json.writeValueAsString(value); }
        catch (JsonProcessingException e) { throw new IllegalStateException("Cannot serialize configuration record"); }
    }
    private <T> T read(String value,Class<T> type) {
        try { return json.readValue(value,type); }
        catch (JsonProcessingException e) { throw new IllegalStateException("Invalid stored configuration record"); }
    }
    private void event(UUID workspace,UUID actor,String action,String reference) {
        events.save(new ConfigurationEvent(workspace,actor,action,reference));
    }
    private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
    private ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT,message); }
    private ResponseStatusException missing(String message) { return new ResponseStatusException(HttpStatus.NOT_FOUND,message); }
}
