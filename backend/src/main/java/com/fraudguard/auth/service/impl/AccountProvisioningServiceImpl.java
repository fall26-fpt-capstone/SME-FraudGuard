package com.fraudguard.auth.service.impl;

import com.fraudguard.auth.dto.request.AccountSetupRequest;
import com.fraudguard.auth.dto.response.*;
import com.fraudguard.auth.entity.*;
import com.fraudguard.auth.repository.*;
import com.fraudguard.auth.service.AccountProvisioningService;
import com.fraudguard.integration.email.service.SetupMailSender;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;

@Service
@Transactional
public class AccountProvisioningServiceImpl implements AccountProvisioningService {
    private final AccountRepository accounts;
    private final AuthSessionRepository sessions;
    private final AccountEventRepository events;
    private final PasswordEncoder passwords;
    private final SetupMailSender mail;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public AccountProvisioningServiceImpl(
            AccountRepository accounts,
            AuthSessionRepository sessions,
            AccountEventRepository events,
            PasswordEncoder passwords,
            SetupMailSender mail,
            Clock clock) {
        this.accounts = accounts;
        this.sessions = sessions;
        this.events = events;
        this.passwords = passwords;
        this.mail = mail;
        this.clock = clock;
    }

    public PersonnelResponse provision(
            UUID actor,
            UUID workspace,
            String key,
            String username,
            String name,
            String email,
            Role role,
            String reference,
            String requester) {
        if (workspace == null
                || key == null
                || username == null
                || !username.matches("[a-z0-9][a-z0-9._-]{0,39}")
                || !Set.of(Role.SME_ADMIN, Role.OPERATOR, Role.INVESTIGATOR).contains(role))
            throw bad();
        String login = username + "@" + key + ".fg";
        if (accounts.existsByLoginName(login))
            throw error(HttpStatus.CONFLICT, "Login identifier already exists");
        byte[] unknown = new byte[32];
        random.nextBytes(unknown);
        var account =
                new Account(
                        login,
                        passwords.encode(Base64.getEncoder().encodeToString(unknown)),
                        role,
                        workspace,
                        key);
        account.provision(name.strip(), email.strip());
        accounts.saveAndFlush(account);
        event(actor, account, "ACCOUNT_PROVISIONED", reference, requester);
        return view(account);
    }

    @Transactional(readOnly = true)
    public PersonnelResponse get(UUID workspace, UUID account) {
        return view(find(workspace, account, false));
    }

    @Transactional(readOnly = true)
    public List<PersonnelResponse> list(UUID workspace) {
        return accounts.findByWorkspaceIdOrderByLoginName(workspace).stream()
                .map(this::view)
                .toList();
    }

    public List<AccountHistoryResponse> history(UUID workspace, UUID id) {
        find(workspace, id, false);
        return events
                .findByWorkspaceIdAndAccountIdOrderByOccurredAtDescIdDesc(workspace, id)
                .stream()
                .map(
                        e ->
                                new AccountHistoryResponse(
                                        e.getId(),
                                        e.getActorId(),
                                        e.getAction(),
                                        e.getConfirmationReference(),
                                        e.getRequester(),
                                        e.getRole(),
                                        e.isEnabled(),
                                        e.getAccountVersion(),
                                        e.getOccurredAt()))
                .toList();
    }

    public PersonnelResponse change(
            UUID actor,
            UUID workspace,
            UUID id,
            long version,
            Role role,
            boolean lock,
            String reference) {
        var account = find(workspace, id, true);
        version(account, version);
        if (account.getDeletedAt()!=null) throw error(HttpStatus.CONFLICT,"Account is deleted");
        if (!Set.of(Role.OPERATOR, Role.INVESTIGATOR).contains(account.getRole())
                || (role != null && !Set.of(Role.OPERATOR, Role.INVESTIGATOR).contains(role)))
            throw error(HttpStatus.FORBIDDEN, "Only enterprise personnel can be changed");
        if (role != null) account.changePersonnelRole(role);
        if (lock) account.lockAccess();
        sessions.findByAccountId(id).forEach(AuthSession::revoke);
        accounts.saveAndFlush(account);
        event(actor, account, lock ? "ACCOUNT_LOCKED" : "ROLE_CHANGED", reference, null);
        return view(account);
    }

    public PersonnelResponse unlock(UUID actor, UUID workspace, UUID id, long expected, String reference) {
        var a=find(workspace,id,true); version(a,expected); personnel(a);
        if(a.isEnabled()) throw error(HttpStatus.CONFLICT,"Account is already enabled");
        a.unlockAccess();
        sessions.findByAccountId(id).forEach(AuthSession::revoke);
        accounts.saveAndFlush(a); event(actor,a,"ACCOUNT_UNLOCKED",reference,null);
        return view(a);
    }

    public PersonnelResponse delete(UUID actor, UUID workspace, UUID id, long expected, String reference, Instant now) {
        var a=find(workspace,id,true); version(a,expected);
        if(a.getDeletedAt()!=null) return view(a);
        personnel(a);
        if(a.isEnabled()) throw error(HttpStatus.CONFLICT,"Lock account access before deletion");
        a.softDelete(now);
        sessions.findByAccountId(id).forEach(AuthSession::revoke);
        accounts.saveAndFlush(a); event(actor,a,"ACCOUNT_DELETED",reference,null);
        return view(a);
    }

    private void personnel(Account a) {
        if(a.getDeletedAt()!=null) throw error(HttpStatus.CONFLICT,"Account is deleted");
        if(!Set.of(Role.OPERATOR,Role.INVESTIGATOR).contains(a.getRole()))
            throw error(HttpStatus.FORBIDDEN,"Only enterprise personnel can be managed");
    }

    public PersonnelResponse updatePermissions(UUID actor, UUID workspace, UUID id, long expected) {
        var account = find(workspace, id, true);
        version(account, expected);
        if (!account.isEnabled()
                || !Set.of(Role.OPERATOR, Role.INVESTIGATOR).contains(account.getRole()))
            throw error(HttpStatus.FORBIDDEN, "Personnel field permissions required");
        account.touchPermissions();
        accounts.saveAndFlush(account);
        event(actor, account, "FIELD_PERMISSIONS_CHANGED", null, null);
        return view(account);
    }

    public PersonnelResponse replaceAdministrator(
            UUID actor,
            UUID workspace,
            String key,
            UUID previous,
            long expected,
            String username,
            String name,
            String email,
            String reference) {
        var old = find(workspace, previous, true);
        version(old, expected);
        if (old.getRole() != Role.SME_ADMIN || !old.isEnabled())
            throw error(HttpStatus.CONFLICT, "Select the current enabled SME Admin");
        var next =
                provision(
                        actor,
                        workspace,
                        key,
                        username,
                        name,
                        email,
                        Role.SME_ADMIN,
                        reference,
                        "Platform Admin replacement");
        var sent = deliverSetup(actor, workspace, next.id(), next.version());
        old.lockAccess();
        sessions.findByAccountId(previous).forEach(AuthSession::revoke);
        accounts.saveAndFlush(old);
        event(actor, old, "ADMINISTRATOR_REPLACED", reference, null);
        return sent;
    }

    public PersonnelResponse requestSetup(UUID actor, UUID workspace, UUID id, long version) {
        var account = find(workspace, id, true);
        version(account, version);
        if (!account.isEnabled() || !account.isSetupPending())
            throw error(
                    HttpStatus.CONFLICT, "Only pending enabled accounts may receive setup links");
        account.queueSetup();
        accounts.saveAndFlush(account);
        event(actor, account, "SETUP_REQUESTED", null, null);
        return view(account);
    }

    public PersonnelResponse deliverSetup(UUID actor, UUID workspace, UUID id, long version) {
        var account = find(workspace, id, true);
        version(account, version);
        if (!account.isEnabled()
                || !account.isSetupPending()
                || !account.getDeliveryStatus().equals("PENDING"))
            throw error(HttpStatus.CONFLICT, "No pending setup delivery");
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        account.issueSetup(
                hash(token),
                clock.instant()
                        .truncatedTo(java.time.temporal.ChronoUnit.MICROS)
                        .plus(Duration.ofHours(24)));
        accounts.saveAndFlush(account);
        mail.send(account.getContactEmail(), account.getLoginName(), token);
        event(actor, account, "SETUP_SENT", null, null);
        return view(account);
    }

    public AccountSetupResponse completeSetup(AccountSetupRequest request) {
        if (request.token() == null || !request.token().matches("[A-Za-z0-9_-]{43}")) throw bad();
        var account = accounts.findForSetup(hash(request.token())).orElseThrow(this::bad);
        if (!account.isEnabled()
                || !account.isSetupPending()
                || account.getSetupExpiresAt() == null
                || !clock.instant().isBefore(account.getSetupExpiresAt())
                || !request.password().equals(request.confirmation())
                || request.password().length() < 12
                || request.password().getBytes(StandardCharsets.UTF_8).length > 72) throw bad();
        account.finishSetup(passwords.encode(request.password()));
        accounts.saveAndFlush(account);
        sessions.findByAccountId(account.getId()).forEach(AuthSession::revoke);
        event(account.getId(), account, "SETUP_COMPLETED", null, null);
        return new AccountSetupResponse(account.getWorkspaceKey(), account.getRole().isPlatformRole() ? "/platform/login" : "/login");
    }

    private Account find(UUID workspace, UUID id, boolean write) {
        return (write ? accounts.findForUpdate(id) : accounts.findById(id))
                .filter(a -> workspace.equals(a.getWorkspaceId()))
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Account not found"));
    }

    private void version(Account a, long version) {
        if (a.getVersion() != version) throw error(HttpStatus.CONFLICT, "Account changed; reload");
    }

    private PersonnelResponse view(Account a) {
        return new PersonnelResponse(
                a.getId(),
                a.getWorkspaceId(),
                a.getLoginName(),
                a.getDisplayName(),
                a.getContactEmail(),
                a.getRole(),
                a.isEnabled(),
                a.isSetupPending(),
                a.getDeliveryStatus(),
                a.getSetupExpiresAt(),
                a.getVersion(), a.getDeletedAt());
    }

    private String hash(String token) {
        try {
            return HexFormat.of()
                    .formatHex(
                            MessageDigest.getInstance("SHA-256")
                                    .digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private void event(UUID actor, Account a, String action, String reference, String requester) {
        events.save(
                new AccountEvent(
                        a.getWorkspaceId(),
                        a.getId(),
                        actor,
                        action,
                        reference,
                        requester,
                        a.getRole(),
                        a.isEnabled(),
                        a.getVersion(),
                        clock.instant()));
    }

    private ResponseStatusException bad() {
        return error(HttpStatus.BAD_REQUEST, "Invalid or expired setup request");
    }

    private ResponseStatusException error(HttpStatus status, String message) {
        return new ResponseStatusException(status, message);
    }
}
