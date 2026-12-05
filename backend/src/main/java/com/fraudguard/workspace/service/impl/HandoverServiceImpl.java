package com.fraudguard.workspace.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fraudguard.auth.dto.response.*;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.workspace.dto.request.HandoverRequests.*;
import com.fraudguard.workspace.dto.response.*;
import com.fraudguard.workspace.entity.*;
import com.fraudguard.workspace.repository.*;
import com.fraudguard.workspace.service.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Clock;
import java.util.*;

@Service @Transactional
public class HandoverServiceImpl implements HandoverService {
    private final AuthService auth;
    private final WorkspaceService access;
    private final WorkspaceRepository workspaces;
    private final WorkspaceHandoverRepository handovers;
    private final SpecificationRepository specifications;
    private final StaffAssignmentRepository assignments;
    private final WorkspaceHistoryRepository history;
    private final ObjectMapper json;
    private final Clock clock;
    private final AuditService audit;
    public HandoverServiceImpl(AuthService auth, WorkspaceService access, WorkspaceRepository workspaces,
            WorkspaceHandoverRepository handovers, SpecificationRepository specifications,
            StaffAssignmentRepository assignments, WorkspaceHistoryRepository history, ObjectMapper json, Clock clock, AuditService audit) {
        this.auth=auth; this.access=access; this.workspaces=workspaces; this.handovers=handovers;
        this.specifications=specifications; this.assignments=assignments; this.history=history; this.json=json; this.clock=clock;
        this.audit=audit;
    }
    public HandoverStatus status(UUID actor, UUID session, UUID workspace) {
        access.requireConfigurationAccess(actor, session, workspace, false);
        return response(handovers.findById(workspace).orElse(new WorkspaceHandover(workspace)));
    }
    public void configurationSaved(UUID actor, UUID session, UUID workspace, long draft, long specification) {
        access.requireConfigurationAccess(actor, session, workspace, true);
        var state=handovers.findById(workspace).orElse(new WorkspaceHandover(workspace));
        if (state.getActivatedAt()!=null) return;
        state.configurationSaved(draft, specification); handovers.saveAndFlush(state);
    }
    public void readinessRecorded(UUID actor, UUID session, UUID workspace, UUID release, long draft, long specification) {
        access.requireConfigurationAccess(actor, session, workspace, true);
        var state=find(workspace);
        if (state.getActivatedAt()!=null) return;
        if (!Objects.equals(state.getDraftVersion(),draft) || !Objects.equals(state.getSpecificationVersion(),specification))
            throw conflict("Readiness must reference the current saved configuration");
        currentSpecification(state);
        if (release.equals(state.getReleaseId()) && actor.equals(state.getReadyBy())) return;
        state.ready(release, actor, clock.instant()); handovers.saveAndFlush(state);
        event(workspace,actor,session,"HANDOVER_READY",response(state));
    }
    public HandoverStatus review(UUID actor, UUID session, UUID workspace, Review request) {
        var account=account(actor,session);
        if (account.role()!=Role.PLATFORM_ADMIN) throw forbidden();
        lock(workspace); var state=find(workspace); version(state,request.version()); beforeActivation(state); eligible(state);
        if (!request.releaseId().equals(state.getReleaseId())) throw conflict("Readiness release changed");
        if (request.approved()) state.approve(actor,clock.instant(),note(request.comment()));
        else {
            if (note(request.comment())==null) throw bad("Explain the requested changes");
            state.requestChanges(note(request.comment()));
        }
        handovers.saveAndFlush(state); event(workspace,actor,session,request.approved()?"HANDOVER_APPROVED":"HANDOVER_RETURNED",response(state));
        return response(state);
    }
    public HandoverStatus requestChanges(UUID actor, UUID session, UUID workspace, Change request) {
        ownAdmin(account(actor,session),workspace); lock(workspace);
        var state=find(workspace); version(state,request.version()); beforeActivation(state);
        state.requestChanges(request.comment().strip()); handovers.saveAndFlush(state);
        event(workspace,actor,session,"HANDOVER_CHANGES_REQUESTED",response(state)); return response(state);
    }
    public PlanWorkspace planWorkspace(UUID actor, UUID session, UUID workspace, boolean write) {
        var account=account(actor,session);
        if (account.role()!=Role.PLATFORM_ADMIN) ownAdmin(account,workspace);
        if (write) lock(workspace); else if (!workspaces.existsById(workspace)) throw missing();
        return planState(workspace);
    }
    public PlanWorkspace lockForVerifiedPayment(UUID workspace) { lock(workspace); return planState(workspace); }
    public HandoverStatus activate(UUID actor, UUID session, UUID workspace, Activate request) {
        ownAdmin(account(actor,session),workspace); lock(workspace); var state=find(workspace);
        if (!Boolean.TRUE.equals(request.accepted())) throw bad("Explicit handover acceptance required");
        if (state.getActivatedAt()!=null) {
            if (!request.releaseId().equals(state.getReleaseId())) throw conflict("Enterprise was activated with another release");
            return response(state);
        }
        version(state,request.version()); eligible(state);
        if (state.getApprovedAt()==null || !request.releaseId().equals(state.getReleaseId()))
            throw conflict("Current Platform Admin approval required");
        state.activate(actor,clock.instant()); handovers.saveAndFlush(state);
        event(workspace,actor,session,"WORKSPACE_ACTIVATED",response(state)); return response(state);
    }
    private PlanWorkspace planState(UUID workspace) {
        var state=handovers.findById(workspace).orElse(null);
        return new PlanWorkspace(workspace,state==null?null:state.getActivatedAt(),state==null?null:state.getReleaseId());
    }
    private SessionResponse account(UUID actor,UUID session) {
        var account=auth.resolveSession(actor,session); if (account.mustChangePassword()) throw forbidden(); return account;
    }
    private void ownAdmin(SessionResponse actor,UUID workspace) {
        if (actor.role()!=Role.SME_ADMIN) throw forbidden();
        if (!workspace.equals(actor.workspaceId())) throw missing();
    }
    private void eligible(WorkspaceHandover state) {
        if (state.getReadyAt()==null || state.getReleaseId()==null
                || !assignments.existsByWorkspaceIdAndStaffIdAndActiveTrue(state.getWorkspaceId(),state.getReadyBy()))
            throw conflict("Current assigned Staff readiness required");
        currentSpecification(state);
    }
    private void currentSpecification(WorkspaceHandover state) {
        if (!specifications.findById(state.getWorkspaceId()).map(s->s.getVersion().equals(state.getSpecificationVersion())).orElse(false))
            throw conflict("Specification changed; save, retest and resubmit readiness");
    }
    private void beforeActivation(WorkspaceHandover state) { if (state.getActivatedAt()!=null) throw conflict("Enterprise is already operational"); }
    private void version(WorkspaceHandover state,Long expected) { if (!Objects.equals(state.getVersion(),expected)) throw conflict("Handover changed; reload"); }
    private WorkspaceHandover find(UUID workspace) { return handovers.findById(workspace).orElseThrow(()->conflict("No saved configuration/readiness")); }
    private void lock(UUID workspace) { workspaces.findForUpdate(workspace).orElseThrow(this::missing); }
    private String note(String value) { return value==null || value.isBlank()?null:value.strip(); }
    private HandoverStatus response(WorkspaceHandover s) {
        String stage=s.getActivatedAt()!=null?"ACTIVE":s.getApprovedAt()!=null?"APPROVED":s.getReadyAt()!=null?"READY_FOR_REVIEW":s.getComment()!=null?"CHANGES_REQUESTED":"AWAITING_READINESS";
        if (s.getActivatedAt()==null && s.getDraftVersion()!=null
                && !specifications.findById(s.getWorkspaceId()).map(spec->spec.getVersion().equals(s.getSpecificationVersion())).orElse(false))
            stage="STALE_CONFIGURATION";
        else if (s.getActivatedAt()==null && s.getReadyAt()!=null
                && !assignments.existsByWorkspaceIdAndStaffIdAndActiveTrue(s.getWorkspaceId(),s.getReadyBy())) stage="READINESS_REVOKED";
        return new HandoverStatus(s.getWorkspaceId(),s.getVersion()==null?0:s.getVersion(),stage,s.getDraftVersion(),s.getSpecificationVersion(),
                s.getReleaseId(),s.getReadyBy(),s.getReadyAt(),s.getApprovedBy(),s.getApprovedAt(),s.getActivatedBy(),s.getActivatedAt(),s.getComment());
    }
    private void event(UUID workspace,UUID actor,UUID session,String action,HandoverStatus details) {
        try {
            var account=auth.resolveSession(actor,session);
            history.save(new WorkspaceEvent(workspace,actor,account.displayName(),action,
                    workspaces.findById(workspace).orElseThrow(this::missing).getVersion(),json.writeValueAsString(details)));
            audit.record(workspace,actor,action,workspace);
        } catch (JsonProcessingException e) { throw new IllegalStateException("Handover history could not be saved",e); }
    }
    private ResponseStatusException missing() { return new ResponseStatusException(HttpStatus.NOT_FOUND,"Workspace not found"); }
    private ResponseStatusException forbidden() { return new ResponseStatusException(HttpStatus.FORBIDDEN,"Access denied"); }
    private ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT,message); }
    private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
}
