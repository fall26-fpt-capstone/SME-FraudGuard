package com.fraudguard.member.service.impl;

import com.fraudguard.audit.service.AuditService;
import com.fraudguard.auth.dto.response.*;
import com.fraudguard.auth.service.*;
import com.fraudguard.configuration.service.ConfigurationService;
import com.fraudguard.investigation.service.InvestigationService;
import com.fraudguard.member.dto.request.PersonnelRequests.*;
import com.fraudguard.member.entity.FieldPermission;
import com.fraudguard.member.repository.FieldPermissionRepository;
import com.fraudguard.member.service.PersonnelService;
import com.fraudguard.workspace.service.*;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.*;
import java.util.stream.Collectors;

@Service
@Transactional
public class PersonnelServiceImpl implements PersonnelService {
    private final AuthService auth;
    private final AccountProvisioningService accounts;
    private final WorkspaceService workspaces;
    private final HandoverService handover;
    private final ConfigurationService configuration;
    private final FieldPermissionRepository permissions;
    private final Clock clock;
    private final InvestigationService investigation;
    private final AuditService audit;

    public PersonnelServiceImpl(
            AuthService auth,
            AccountProvisioningService accounts,
            WorkspaceService workspaces,
            HandoverService handover,
            ConfigurationService configuration,
            FieldPermissionRepository permissions,
            Clock clock,
            InvestigationService investigation,
            AuditService audit) {
        this.auth = auth;
        this.accounts = accounts;
        this.workspaces = workspaces;
        this.handover = handover;
        this.configuration = configuration;
        this.permissions = permissions;
        this.clock = clock;
        this.investigation = investigation;
        this.audit = audit;
    }

    public List<PersonnelResponse> list(UUID actor, UUID session, UUID workspace) {
        var a = account(actor, session);
        workspaces.requireConfigurationAccess(actor, session, workspace, false);
        return accounts.list(workspace);
    }

    public List<AccountHistoryResponse> history(
            UUID actor, UUID session, UUID workspace, UUID member) {
        account(actor, session);
        workspaces.requireConfigurationAccess(actor, session, workspace, false);
        return accounts.history(workspace, member);
    }

    public PersonnelResponse replaceAdministrator(
            UUID actor, UUID session, UUID workspace, ReplaceAdministrator request) {
        var a = account(actor, session);
        if (a.role() != Role.PLATFORM_ADMIN) throw forbidden();
        handover.planWorkspace(actor, session, workspace, true);
        var w = workspaces.get(actor, session, workspace);
        var result =
                accounts.replaceAdministrator(
                        actor,
                        workspace,
                        w.workspaceKey(),
                        request.previousAdminId(),
                        request.version(),
                        request.username(),
                        request.displayName(),
                        request.deliveryEmail(),
                        request.confirmationReference());
        audit.record(workspace, actor, "ADMINISTRATOR_REPLACED", result.id());
        return result;
    }

    public PersonnelResponse create(UUID actor, UUID session, UUID workspace, Create request) {
        var a = account(actor, session);
        if (a.role() != Role.IMPLEMENTATION_STAFF
                || !Set.of(Role.OPERATOR, Role.INVESTIGATOR).contains(request.role()))
            throw forbidden();
        workspaces.requireConfigurationAccess(actor, session, workspace, true);
        var w = workspaces.get(actor, session, workspace);
        var result =
                accounts.provision(
                        actor,
                        workspace,
                        w.workspaceKey(),
                        request.username(),
                        request.displayName(),
                        request.contactEmail(),
                        request.role(),
                        request.confirmationReference(),
                        request.requester());
        audit.record(workspace, actor, "ACCOUNT_PROVISIONED", result.id());
        return result;
    }

    public PersonnelResponse change(
            UUID actor, UUID session, UUID workspace, UUID member, Change request) {
        ownAdmin(actor, session, workspace);
        handover.planWorkspace(actor, session, workspace, true);
        if (request.role() == null && !request.lock())
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Specify a personnel role or lock access");
        if (!request.lock() && request.role() != accounts.get(workspace, member).role())
            investigation.requireRoleChangeSafe(workspace, member);
        var result =
                accounts.change(
                        actor,
                        workspace,
                        member,
                        request.version(),
                        request.role(),
                        request.lock(),
                        request.confirmationReference());
        permissions.deleteByWorkspaceIdAndAccountId(workspace, member);
        audit.record(workspace, actor, request.lock() ? "ACCOUNT_LOCKED" : "ROLE_CHANGED", member);
        return result;
    }

    public PersonnelResponse unlock(UUID actor,UUID session,UUID workspace,UUID member,Lifecycle request) {
        ownAdmin(actor,session,workspace);
        handover.planWorkspace(actor,session,workspace,true);
        var result=accounts.unlock(actor,workspace,member,request.version(),request.confirmationReference());
        permissions.deleteByWorkspaceIdAndAccountId(workspace,member);
        audit.record(workspace,actor,"ACCOUNT_UNLOCKED",member);
        return result;
    }
    public PersonnelResponse delete(UUID actor,UUID session,UUID workspace,UUID member,Lifecycle request) {
        ownAdmin(actor,session,workspace);
        handover.planWorkspace(actor,session,workspace,true);
        var target=accounts.get(workspace,member);
        if(target.deletedAt()!=null) {
            if(target.version()!=request.version()) throw new ResponseStatusException(HttpStatus.CONFLICT,"Account changed; reload");
            return target;
        }
        investigation.requireRoleChangeSafe(workspace,member);
        var result=accounts.delete(actor,workspace,member,request.version(),request.confirmationReference(),clock.instant());
        permissions.deleteByWorkspaceIdAndAccountId(workspace,member);
        audit.record(workspace,actor,"ACCOUNT_DELETED",member);
        return result;
    }

    public PersonnelResponse setup(
            UUID actor,
            UUID session,
            UUID workspace,
            UUID member,
            Version request,
            boolean deliver) {
        var a = account(actor, session);
        var target = accounts.get(workspace, member);
        if (a.role() == Role.PLATFORM_ADMIN)
            handover.planWorkspace(actor, session, workspace, true);
        else {
            if (a.role() != Role.IMPLEMENTATION_STAFF
                    || !Set.of(Role.OPERATOR, Role.INVESTIGATOR).contains(target.role()))
                throw forbidden();
            workspaces.requireConfigurationAccess(actor, session, workspace, true);
        }
        return deliver
                ? accounts.deliverSetup(actor, workspace, member, request.version())
                : accounts.requestSetup(actor, workspace, member, request.version());
    }

    public Set<String> grants(UUID actor, UUID session, UUID workspace, UUID member) {
        ownAdmin(actor, session, workspace);
        accounts.get(workspace, member);
        return fields(workspace, member);
    }

    public Set<String> grants(
            UUID actor, UUID session, UUID workspace, UUID member, Grants request) {
        ownAdmin(actor, session, workspace);
        handover.planWorkspace(actor, session, workspace, true);
        var target = accounts.get(workspace, member);
        if (!target.enabled() || !Set.of(Role.OPERATOR, Role.INVESTIGATOR).contains(target.role()))
            throw forbidden();
        var sensitive =
                configuration.get(actor, session, workspace).definition().fields().stream()
                        .filter(f -> Boolean.TRUE.equals(f.sensitive()))
                        .map(f -> f.name())
                        .collect(Collectors.toSet());
        if (!sensitive.containsAll(request.fields()))
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Permissions must reference declared sensitive fields");
        accounts.updatePermissions(actor, workspace, member, request.version());
        audit.record(workspace, actor, "FIELD_PERMISSIONS_CHANGED", member);
        permissions.deleteByWorkspaceIdAndAccountId(workspace, member);
        permissions.flush();
        request.fields()
                .forEach(
                        f ->
                                permissions.save(
                                        new FieldPermission(
                                                workspace, member, f, actor, clock.instant())));
        return Set.copyOf(request.fields());
    }

    public Set<String> permittedFields(UUID actor, UUID session, UUID workspace) {
        var a = account(actor, session);
        if (!workspace.equals(a.workspaceId())
                || !Set.of(Role.OPERATOR, Role.INVESTIGATOR).contains(a.role())) throw forbidden();
        return fields(workspace, actor);
    }

    private Set<String> fields(UUID workspace, UUID member) {
        return permissions.findByWorkspaceIdAndAccountId(workspace, member).stream()
                .map(FieldPermission::getFieldName)
                .collect(Collectors.toUnmodifiableSet());
    }

    private SessionResponse account(UUID actor, UUID session) {
        var a = auth.resolveSession(actor, session);
        if (a.mustChangePassword()) throw forbidden();
        return a;
    }

    private void ownAdmin(UUID actor, UUID session, UUID workspace) {
        var a = account(actor, session);
        if (a.role() != Role.SME_ADMIN) throw forbidden();
        if (!workspace.equals(a.workspaceId()))
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Workspace not found");
    }

    private ResponseStatusException forbidden() {
        return new ResponseStatusException(
                HttpStatus.FORBIDDEN, "Personnel action is not permitted");
    }
}
