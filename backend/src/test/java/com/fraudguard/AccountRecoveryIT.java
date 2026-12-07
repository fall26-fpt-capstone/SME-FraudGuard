package com.fraudguard;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.*;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.entity.Account;
import com.fraudguard.auth.repository.AccountRepository;
import com.fraudguard.auth.service.PasswordRecoveryService;
import com.fraudguard.integration.email.service.PasswordResetMailSender;
import com.fraudguard.investigation.entity.InvestigationCase;
import com.fraudguard.investigation.repository.InvestigationCaseRepository;
import com.fraudguard.member.entity.FieldPermission;
import com.fraudguard.member.repository.FieldPermissionRepository;
import com.fraudguard.workspace.entity.Workspace;
import com.fraudguard.workspace.repository.WorkspaceRepository;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;

import java.time.*;
import java.util.*;
import java.util.concurrent.*;

@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
class AccountRecoveryIT {
    static final String OLD = "Synthetic-original-password-123",
            NEW = "Synthetic-recovered-password-456";
    static final String HASH = new BCryptPasswordEncoder(4).encode(OLD);

    @Container @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AccountRepository accounts;
    @Autowired WorkspaceRepository workspaces;
    @Autowired PasswordRecoveryService recovery;
    @Autowired JdbcTemplate jdbc;
    @Autowired InvestigationCaseRepository cases;
    @Autowired FieldPermissionRepository permissions;
    @MockBean PasswordResetMailSender mail;
    @MockBean Clock clock;
    Instant now;
    Workspace workspace;
    Account employee, sme, otherAdmin, platform;
    String employeeSession, adminSession, otherSession, platformSession;
    String delivered;

    @BeforeEach
    void prepare() throws Exception {
        now = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        when(clock.instant()).thenAnswer(i -> now);
        when(clock.getZone()).thenReturn(ZoneOffset.UTC);
        workspace = workspace();
        employee = account(Role.OPERATOR, workspace, true);
        sme = account(Role.SME_ADMIN, workspace, true);
        otherAdmin = account(Role.SME_ADMIN, workspace(), true);
        platform = account(Role.PLATFORM_ADMIN, null, true);
        employeeSession = login(employee, OLD).path("accessToken").asText();
        adminSession = login(sme, OLD).path("accessToken").asText();
        otherSession = login(otherAdmin, OLD).path("accessToken").asText();
        platformSession = login(platform, OLD).path("accessToken").asText();
        doAnswer(
                        i -> {
                            delivered = i.getArgument(2);
                            return null;
                        })
                .when(mail)
                .resetLink(any(), any(), any());
    }

    @Test
    void forgotIsGenericScopedRateLimitedAndDoesNotSendSynchronously() throws Exception {
        String accepted =
                forgot(employee)
                        .andExpect(status().isAccepted())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        for (var body :
                List.of(
                        Map.of(
                                "loginName",
                                "missing",
                                "portal",
                                "ENTERPRISE",
                                "workspaceKey",
                                workspace.getWorkspaceKey()),
                        Map.of(
                                "loginName",
                                employee.getLoginName(),
                                "portal",
                                "ENTERPRISE",
                                "workspaceKey",
                                otherAdmin.getWorkspaceKey()),
                        Map.of("loginName", employee.getLoginName(), "portal", "PLATFORM"))) {
            mvc.perform(
                            post("/api/v1/auth/forgot-password")
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(json.writeValueAsString(body)))
                    .andExpect(status().isAccepted())
                    .andExpect(content().string(accepted));
        }
        for (int i = 0; i < 10; i++) forgot(employee).andExpect(status().isAccepted());
        assertThat(mailCount(employee)).isEqualTo(1);
        verifyNoInteractions(mail);
        for (int i = 0; i < 6; i++) {
            now = now.plusSeconds(61);
            forgot(employee).andExpect(status().isAccepted());
        }
        assertThat(mailCount(employee)).isEqualTo(5);
        now = now.plusSeconds(3600);
        forgot(employee).andExpect(status().isAccepted());
        assertThat(mailCount(employee)).isEqualTo(6);
    }

    @Test
    void resetIsSingleUseHashedAndRevokesAllPreviousSessions() throws Exception {
        String second = login(employee, OLD).path("accessToken").asText();
        String token = issue(employee);
        String hash =
                jdbc.queryForObject(
                        "select token_hash from auth_password_resets where account_id=?",
                        String.class,
                        employee.getId());
        assertThat(hash).hasSize(64).isNotEqualTo(token);
        assertThat(
                        jdbc.queryForList(
                                        "select * from auth_recovery_mail where account_id=?",
                                        employee.getId())
                                .toString())
                .doesNotContain(token, OLD, NEW);
        reset(token, NEW)
                .andExpect(status().isNoContent())
                .andExpect(header().string("Cache-Control", "no-store"));
        reset(token, NEW).andExpect(status().isBadRequest());
        for (String session : List.of(employeeSession, second))
            mvc.perform(get("/api/v1/auth/session").header("Authorization", "Bearer " + session))
                    .andExpect(status().isUnauthorized());
        loginRequest(employee, OLD).andExpect(status().isUnauthorized());
        loginRequest(employee, NEW).andExpect(status().isOk());
        for (UUID id :
                jdbc.queryForList(
                        "select id from auth_recovery_mail where account_id=? and"
                            + " kind='PASSWORD_CHANGED'",
                        UUID.class,
                        employee.getId())) recovery.dispatch(id);
        verify(mail).changed(employee.getContactEmail(), employee.getLoginName());
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from auth_recovery_events where account_id=? and"
                                    + " action='PASSWORD_RESET_COMPLETED'",
                                Integer.class,
                                employee.getId()))
                .isEqualTo(1);
    }

    @Test
    void resendExpiryPasswordChangesAndLocksInvalidateTokens() throws Exception {
        String first = issue(employee);
        now = now.plusSeconds(61);
        String second = issue(employee);
        assertThat(second).isNotEqualTo(first);
        reset(first, NEW).andExpect(status().isBadRequest());
        now = now.plusSeconds(1800);
        reset(second, NEW).andExpect(status().isBadRequest());
        now = now.plusSeconds(1);
        String third = issue(employee);
        call(
                        post("/api/v1/auth/password"),
                        employeeSession,
                        Map.of("currentPassword", OLD, "newPassword", NEW, "confirmation", NEW))
                .andExpect(status().isOk());
        reset(third, "Another-password-9876").andExpect(status().isBadRequest());
        now = now.plusSeconds(61);
        String fourth = issue(employee);
        var locked = lock(employee);
        call(
                        post(path(employee) + "/unlock"),
                        adminSession,
                        Map.of(
                                "version",
                                locked.path("version").asLong(),
                                "confirmationReference",
                                "Verified unlock"))
                .andExpect(status().isOk());
        reset(fourth, "Another-password-9876").andExpect(status().isBadRequest());
        mvc.perform(
                        get("/api/v1/auth/session")
                                .header("Authorization", "Bearer " + employeeSession))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void onlyOneConcurrentResetCanConsumeTheToken() throws Exception {
        String token = issue(employee);
        var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            Callable<Integer> action =
                    () -> {
                        start.await();
                        return reset(token, NEW).andReturn().getResponse().getStatus();
                    };
            var a = pool.submit(action);
            var b = pool.submit(action);
            start.countDown();
            assertThat(List.of(a.get(30, TimeUnit.SECONDS), b.get(30, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(204, 400);
        }
    }

    @Test
    void ineligibleAccountsAndWrongPayloadsDoNotBypassAccountSetupOrLock() throws Exception {
        var locked = account(Role.INVESTIGATOR, workspace, true);
        locked.lockAccess();
        accounts.saveAndFlush(locked);
        var pending = account(Role.INVESTIGATOR, workspace, false);
        pending.provision("Pending", "pending@example.test");
        accounts.saveAndFlush(pending);
        var deleted = account(Role.OPERATOR, workspace, true);
        deleted.softDelete(now);
        accounts.saveAndFlush(deleted);
        var noContact = account(Role.OPERATOR, workspace, true);
        org.springframework.test.util.ReflectionTestUtils.setField(noContact, "contactEmail", null);
        accounts.saveAndFlush(noContact);
        for (var a : List.of(locked, pending, deleted, noContact)) {
            forgot(a).andExpect(status().isAccepted());
            assertThat(mailCount(a)).isZero();
        }
        for (var body :
                List.of(
                        Map.of(
                                "token",
                                "a".repeat(43),
                                "password",
                                NEW,
                                "confirmation",
                                "different"),
                        Map.of(
                                "token",
                                "a".repeat(43),
                                "password",
                                "é".repeat(40),
                                "confirmation",
                                "é".repeat(40)),
                        Map.of("token", "bad", "password", NEW, "confirmation", NEW),
                        Map.of(
                                "token",
                                "a".repeat(43),
                                "password",
                                NEW,
                                "confirmation",
                                NEW,
                                "role",
                                "PLATFORM_ADMIN")))
            mvc.perform(
                            post("/api/v1/auth/reset-password")
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content(json.writeValueAsString(body)))
                    .andExpect(status().isBadRequest());
        verifyNoInteractions(mail);
    }

    @Test
    void platformRecoveryUsesTheConfiguredContactAndSeparateSecurityHistory() throws Exception {
        String token = issue(platform);
        reset(token, NEW).andExpect(status().isNoContent());
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from auth_recovery_events where account_id=? and"
                                    + " workspace_id is null",
                                Integer.class,
                                platform.getId()))
                .isGreaterThanOrEqualTo(3);
        verify(mail).resetLink(platform.getContactEmail(), platform.getLoginName(), token);
    }

    @Test
    void deliveryFailureIsIndependentAndSupersededQueuedLinksAreCancelled() throws Exception {
        forgot(employee).andExpect(status().isAccepted());
        UUID id = latestLink(employee);
        doThrow(new IllegalStateException("PRIVATE SMTP DETAIL"))
                .when(mail)
                .resetLink(any(), any(), any());
        recovery.dispatch(id);
        assertThat(
                        jdbc.queryForObject(
                                "select status from auth_recovery_mail where id=?",
                                String.class,
                                id))
                .isEqualTo("RETRY");
        assertThat(
                        jdbc.queryForObject(
                                "select token_hash from auth_password_resets where account_id=?",
                                String.class,
                                employee.getId()))
                .isNull();
        now = now.plusSeconds(61);
        forgot(employee).andExpect(status().isAccepted());
        now = now.plusSeconds(61);
        recovery.dispatch(id);
        assertThat(
                        jdbc.queryForObject(
                                "select status from auth_recovery_mail where id=?",
                                String.class,
                                id))
                .isEqualTo("CANCELLED");
        doAnswer(
                        i -> {
                            delivered = i.getArgument(2);
                            return null;
                        })
                .when(mail)
                .resetLink(any(), any(), any());
        recovery.dispatch(latestLink(employee));
        reset(delivered, NEW).andExpect(status().isNoContent());
        doThrow(new IllegalStateException("PRIVATE SMTP DETAIL")).when(mail).changed(any(), any());
        for (UUID message :
                jdbc.queryForList(
                        "select id from auth_recovery_mail where account_id=? and"
                            + " kind='PASSWORD_CHANGED'",
                        UUID.class,
                        employee.getId())) recovery.dispatch(message);
        loginRequest(employee, NEW).andExpect(status().isOk());
        assertThat(
                        jdbc.queryForList(
                                        "select * from auth_recovery_events where account_id=?",
                                        employee.getId())
                                .toString())
                .doesNotContain("PRIVATE", delivered);
    }

    @Test
    void unlockIsScopedVersionedAndNeverRevivesSessionsOrGrants() throws Exception {
        permissions.saveAndFlush(
                new FieldPermission(
                        workspace.getId(), employee.getId(), "contact", sme.getId(), now));
        var locked = lock(employee);
        long version = locked.path("version").asLong();
        var body = Map.of("version", version, "confirmationReference", "Confirmed request");
        call(post(path(employee) + "/unlock"), otherSession, body).andExpect(status().isNotFound());
        call(post(path(employee) + "/unlock"), platformSession, body)
                .andExpect(status().isForbidden());
        call(
                        post(path(employee) + "/unlock"),
                        adminSession,
                        Map.of("version", version - 1, "confirmationReference", "Old version"))
                .andExpect(status().isConflict());
        call(post(path(employee) + "/unlock"), adminSession, body)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true));
        mvc.perform(
                        get("/api/v1/auth/session")
                                .header("Authorization", "Bearer " + employeeSession))
                .andExpect(status().isUnauthorized());
        loginRequest(employee, OLD).andExpect(status().isOk());
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from member_field_permissions where account_id=?",
                                Integer.class,
                                employee.getId()))
                .isZero();
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from auth_account_events where account_id=? and"
                                    + " action='ACCOUNT_UNLOCKED'",
                                Integer.class,
                                employee.getId()))
                .isEqualTo(1);
    }

    @Test
    void softDeletionRequiresLockAndReassignmentAndPreservesAttribution() throws Exception {
        var body =
                Map.of("version", employee.getVersion(), "confirmationReference", "Delete request");
        call(delete(path(employee)), adminSession, body).andExpect(status().isConflict());
        UUID caseId = UUID.randomUUID();
        var c =
                new InvestigationCase(
                        caseId,
                        workspace.getId(),
                        employee.getId(),
                        "synthetic-protected-history",
                        now);
        c.assign(employee.getId(), now);
        cases.saveAndFlush(c);
        var locked = lock(employee);
        body =
                Map.of(
                        "version",
                        locked.path("version").asLong(),
                        "confirmationReference",
                        "Delete request");
        call(delete(path(employee)), otherSession, body).andExpect(status().isNotFound());
        call(delete(path(employee)), adminSession, body).andExpect(status().isConflict());
        var assignee = account(Role.INVESTIGATOR, workspace, true);
        c = cases.findById(caseId).orElseThrow();
        c.assign(assignee.getId(), now.plusSeconds(1));
        cases.saveAndFlush(c);
        var result =
                json.readTree(
                        call(delete(path(employee)), adminSession, body)
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.enabled").value(false))
                                .andExpect(jsonPath("$.deletedAt").isNotEmpty())
                                .andReturn()
                                .getResponse()
                                .getContentAsString());
        assertThat(accounts.findById(employee.getId())).isPresent();
        assertThat(cases.findById(caseId).orElseThrow().getCreatedBy()).isEqualTo(employee.getId());
        call(
                        post(path(employee) + "/unlock"),
                        adminSession,
                        Map.of(
                                "version",
                                result.path("version").asLong(),
                                "confirmationReference",
                                "Cannot restore"))
                .andExpect(status().isConflict());
        call(
                        delete(path(employee)),
                        adminSession,
                        Map.of(
                                "version",
                                result.path("version").asLong(),
                                "confirmationReference",
                                "Repeat"))
                .andExpect(status().isOk());
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from auth_account_events where account_id=? and"
                                    + " action='ACCOUNT_DELETED'",
                                Integer.class,
                                employee.getId()))
                .isEqualTo(1);
        mvc.perform(
                        get("/api/v1/members/" + employee.getId())
                                .header("Authorization", "Bearer " + adminSession))
                .andExpect(status().isNotFound());
        loginRequest(employee, OLD).andExpect(status().isUnauthorized());
        forgot(employee).andExpect(status().isAccepted());
        assertThat(mailCount(employee)).isZero();
        call(
                        delete(path(sme)),
                        adminSession,
                        Map.of(
                                "version",
                                accounts.findById(sme.getId()).orElseThrow().getVersion(),
                                "confirmationReference",
                                "Not allowed"))
                .andExpect(status().isForbidden());
    }

    @Test
    void pendingInvitationsRemainPendingAfterUnlock() throws Exception {
        var pending = account(Role.INVESTIGATOR, workspace, false);
        pending.provision("Pending", "pending@example.test");
        pending.lockAccess();
        pending=accounts.saveAndFlush(pending);
        call(
                        post(path(pending) + "/unlock"),
                        adminSession,
                        Map.of(
                                "version",
                                pending.getVersion(),
                                "confirmationReference",
                                "Verified"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.setupPending").value(true))
                .andExpect(jsonPath("$.deliveryStatus").value("PENDING"));
        loginRequest(pending, OLD).andExpect(status().isUnauthorized());
    }

    Workspace workspace() {
        String id = UUID.randomUUID().toString();
        return workspaces.saveAndFlush(
                new Workspace(
                        "recovery-" + id,
                        "Synthetic " + id,
                        "Contact",
                        "owner@example.test",
                        null));
    }

    Account account(Role role, Workspace w, boolean ready) {
        var a =
                new Account(
                        "recovery-" + UUID.randomUUID(),
                        HASH,
                        role,
                        w == null ? null : w.getId(),
                        w == null ? null : w.getWorkspaceKey());
        org.springframework.test.util.ReflectionTestUtils.setField(
                a, "contactEmail", "contact-" + a.getId() + "@example.test");
        if (ready) a.changePassword(HASH);
        return accounts.saveAndFlush(a);
    }

    ResultActions forgot(Account a) throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("loginName", a.getLoginName());
        body.put("portal", a.getRole().isPlatformRole() ? "PLATFORM" : "ENTERPRISE");
        if (a.getWorkspaceKey() != null) body.put("workspaceKey", a.getWorkspaceKey());
        return mvc.perform(
                post("/api/v1/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)));
    }

    String issue(Account a) throws Exception {
        forgot(a).andExpect(status().isAccepted());
        recovery.dispatch(latestLink(a));
        assertThat(delivered).isNotNull();
        return delivered;
    }

    UUID latestLink(Account a) {
        return jdbc.queryForObject(
                "select id from auth_recovery_mail where account_id=? and kind='RESET_LINK' order"
                    + " by created_at desc limit 1",
                UUID.class,
                a.getId());
    }

    int mailCount(Account a) {
        return jdbc.queryForObject(
                "select count(*) from auth_recovery_mail where account_id=? and kind='RESET_LINK'",
                Integer.class,
                a.getId());
    }

    ResultActions reset(String token, String password) throws Exception {
        return mvc.perform(
                post("/api/v1/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                                json.writeValueAsString(
                                        Map.of(
                                                "token",
                                                token,
                                                "password",
                                                password,
                                                "confirmation",
                                                password))));
    }

    JsonNode lock(Account a) throws Exception {
        return json.readTree(
                call(
                                patch(path(a)),
                                adminSession,
                                Map.of(
                                        "version",
                                        accounts.findById(a.getId()).orElseThrow().getVersion(),
                                        "lock",
                                        true,
                                        "confirmationReference",
                                        "Verified lock"))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString());
    }

    String path(Account a) {
        return "/api/v1/workspaces/" + a.getWorkspaceId() + "/personnel/" + a.getId();
    }

    ResultActions call(MockHttpServletRequestBuilder r, String token, Object body)
            throws Exception {
        return mvc.perform(
                r.header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)));
    }

    ResultActions loginRequest(Account a, String password) throws Exception {
        Map<String, Object> body = new HashMap<>();
        body.put("loginName", a.getLoginName());
        body.put("password", password);
        body.put("portal", a.getRole().isPlatformRole() ? "PLATFORM" : "ENTERPRISE");
        if (a.getWorkspaceKey() != null) body.put("workspaceKey", a.getWorkspaceKey());
        return mvc.perform(
                post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)));
    }

    JsonNode login(Account a, String password) throws Exception {
        return json.readTree(
                loginRequest(a, password)
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString());
    }
}
