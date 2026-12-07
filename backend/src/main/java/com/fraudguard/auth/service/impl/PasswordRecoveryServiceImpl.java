package com.fraudguard.auth.service.impl;

import com.fraudguard.auth.dto.request.LoginRequest;
import com.fraudguard.auth.dto.request.PasswordRecoveryRequests.*;
import com.fraudguard.auth.entity.*;
import com.fraudguard.auth.repository.*;
import com.fraudguard.auth.service.PasswordRecoveryService;
import com.fraudguard.integration.email.service.PasswordResetMailSender;

import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;

@Service
@Transactional
public class PasswordRecoveryServiceImpl implements PasswordRecoveryService {
    private final AccountRepository accounts;
    private final AuthSessionRepository sessions;
    private final PasswordResetRepository resets;
    private final RecoveryMailRepository deliveries;
    private final RecoveryEventRepository events;
    private final PasswordEncoder passwords;
    private final PasswordResetMailSender mail;
    private final Clock clock;

    public PasswordRecoveryServiceImpl(
            AccountRepository accounts,
            AuthSessionRepository sessions,
            PasswordResetRepository resets,
            RecoveryMailRepository deliveries,
            RecoveryEventRepository events,
            PasswordEncoder passwords,
            PasswordResetMailSender mail,
            Clock clock) {
        this.accounts = accounts;
        this.sessions = sessions;
        this.resets = resets;
        this.deliveries = deliveries;
        this.events = events;
        this.passwords = passwords;
        this.mail = mail;
        this.clock = clock;
    }

    public void request(Forgot request) {
        boolean platform = request.portal() == LoginRequest.Portal.PLATFORM;
        if (platform
                ? request.workspaceKey() != null
                : request.workspaceKey() == null || request.workspaceKey().isBlank())
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Use workspaceKey for ENTERPRISE and omit it for PLATFORM");
        var a = accounts.findByLoginName(request.loginName()).orElse(null);
        if (!eligible(a)
                || a.getRole().isPlatformRole() != platform
                || !Objects.equals(request.workspaceKey(), a.getWorkspaceKey())) return;
        var r = resets.forUpdate(a.getId()).orElseGet(() -> new PasswordResetChallenge(a.getId()));
        if (!r.request(a, now())) return;
        resets.saveAndFlush(r);
        deliveries.save(new RecoveryMail(a.getId(), "RESET_LINK", r.getGeneration(), now()));
        event(a, "RESET_REQUESTED");
    }

    public void reset(Reset request) {
        if (request.token() == null
                || !request.token().matches("[A-Za-z0-9_-]{43}")
                || request.password() == null
                || request.password().isBlank()
                || request.password().length() < 12
                || !request.password().equals(request.confirmation())
                || request.password().getBytes(StandardCharsets.UTF_8).length > 72) throw invalid();
        UUID id = resets.accountForToken(hash(request.token())).orElseThrow(this::invalid);
        var a = accounts.findForUpdate(id).orElseThrow(this::invalid);
        var r = resets.forUpdate(id).orElseThrow(this::invalid);
        if (!eligible(a)
                || !r.matches(a)
                || !hash(request.token()).equals(r.getTokenHash())
                || r.getExpiresAt() == null
                || !now().isBefore(r.getExpiresAt())
                || passwords.matches(request.password(), a.getPasswordHash())) throw invalid();
        a.changePassword(passwords.encode(request.password()));
        accounts.saveAndFlush(a);
        sessions.findByAccountId(id).forEach(AuthSession::revoke);
        r.consume();
        resets.flush();
        deliveries.save(new RecoveryMail(id, "PASSWORD_CHANGED", r.getGeneration(), now()));
        event(a, "PASSWORD_RESET_COMPLETED");
    }

    @Transactional(readOnly = true)
    public List<UUID> due() {
        return deliveries.due(now(), org.springframework.data.domain.PageRequest.of(0, 20));
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void dispatch(UUID mailId) {
        var initial = deliveries.findById(mailId).orElse(null);
        if (initial == null) return;
        // Every mutation takes the account lock first, then challenge/delivery locks.
        var a = accounts.findForUpdate(initial.getAccountId()).orElseThrow();
        var d = deliveries.forUpdate(mailId).orElseThrow();
        if (!Set.of("PENDING", "RETRY").contains(d.getStatus())
                || d.getNextAttemptAt().isAfter(now())) return;
        if (a.getDeletedAt() != null
                || a.getContactEmail() == null
                || a.getContactEmail().isBlank()) {
            d.cancel();
            return;
        }
        if (d.getKind().equals("PASSWORD_CHANGED")) {
            try {
                mail.changed(a.getContactEmail(), a.getLoginName());
                d.sent();
                event(a, "RESET_CONFIRMATION_SUBMITTED");
            } catch (RuntimeException ex) {
                d.failed(now());
            }
            return;
        }
        var r = resets.forUpdate(a.getId()).orElse(null);
        if (!eligible(a)
                || r == null
                || r.getGeneration() != d.getGeneration()
                || !r.matches(a)
                || !now().isBefore(r.getLastRequestedAt().plusSeconds(3600))) {
            d.cancel();
            return;
        }
        byte[] bytes = new byte[32];
        new SecureRandom().nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        try {
            mail.resetLink(a.getContactEmail(), a.getLoginName(), token);
            r.issue(hash(token), now().plusSeconds(1800));
            d.sent();
            event(a, "RESET_LINK_SUBMITTED");
        } catch (RuntimeException ex) {
            d.failed(now());
        }
    }

    private boolean eligible(Account a) {
        return a != null
                && a.isEnabled()
                && a.getDeletedAt() == null
                && !a.isSetupPending()
                && !a.isMustChangePassword()
                && a.getContactEmail() != null
                && !a.getContactEmail().isBlank();
    }

    private Instant now() {
        return clock.instant().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
    }

    private void event(Account a, String action) {
        events.save(new RecoveryEvent(a, action, now()));
    }

    private String hash(String token) {
        try {
            return HexFormat.of()
                    .formatHex(
                            MessageDigest.getInstance("SHA-256")
                                    .digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("Token hashing unavailable");
        }
    }

    private ResponseStatusException invalid() {
        return new ResponseStatusException(
                HttpStatus.BAD_REQUEST, "Invalid or expired password-reset request");
    }
}
