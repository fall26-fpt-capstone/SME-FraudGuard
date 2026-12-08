package com.fraudguard;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.*;
import com.fraudguard.auth.dto.request.LoginRequest;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.entity.Account;
import com.fraudguard.auth.repository.AccountRepository;
import com.fraudguard.integration.email.service.SetupMailSender;
import com.fraudguard.workspace.entity.StaffAssignment;
import com.fraudguard.workspace.repository.StaffAssignmentRepository;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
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
class EnterpriseProvisioningIT {
    private static final String PASSWORD = "Synthetic-provision-password-123";
    private static final String HASH = new BCryptPasswordEncoder(4).encode(PASSWORD);

    @Container @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AccountRepository accounts;
    @Autowired StaffAssignmentRepository assignments;
    @MockBean SetupMailSender mail;
    @MockBean Clock clock;
    private Instant now;
    private String admin, staff, outsider;
    private UUID staffId;
    private String delivered;

    @BeforeEach
    void prepare() throws Exception {
        now = Instant.now();
        when(clock.instant()).thenAnswer(i -> now);
        when(clock.getZone()).thenReturn(ZoneOffset.UTC);
        admin = platform(Role.PLATFORM_ADMIN);
        staff = platform(Role.IMPLEMENTATION_STAFF);
        outsider = platform(Role.IMPLEMENTATION_STAFF);
        staffId =
                UUID.fromString(
                        json.readTree(Base64.getUrlDecoder().decode(staff.split("\\.")[1]))
                                .path("sub")
                                .asText());
        doAnswer(
                        i -> {
                            delivered = i.getArgument(2);
                            return null;
                        })
                .when(mail)
                .send(any(), any(), any());
    }

    @Test
    void createsEnterpriseAndAdminAtomicallyAndOnlySetupTokenAllowsFirstLogin() throws Exception {
        var created = create();
        var w = created.path("enterprise");
        var a = created.path("administrator");
        assertThat(a.path("deliveryStatus").asText()).isEqualTo("PENDING");
        assertThat(created.toString()).doesNotContain("password", "setupToken", "hash");
        login(a.path("loginName").asText(), w.path("workspaceKey").asText())
                .andExpect(status().isUnauthorized());
        var sent =
                body(
                        call(
                                        post(personnel(w, a) + "/setup-delivery"),
                                        admin,
                                        Map.of("version", a.path("version").asLong()))
                                .andExpect(status().isOk())
                                .andReturn());
        assertThat(sent.path("deliveryStatus").asText()).isEqualTo("SENT");
        assertThat(
                        accounts.findById(UUID.fromString(a.path("id").asText()))
                                .orElseThrow()
                                .getSetupTokenHash())
                .isNotEqualTo(delivered)
                .hasSize(64);
        setup(delivered).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.workspaceKey").value(w.path("workspaceKey").asText()))
                .andExpect(jsonPath("$.loginPath").value("/login"))
                .andExpect(jsonPath("$.token").doesNotExist())
                .andExpect(jsonPath("$.password").doesNotExist());
        setup(delivered).andExpect(status().isBadRequest());
        login(a.path("loginName").asText(), w.path("workspaceKey").asText())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.account.mustChangePassword").value(false));
    }

    @Test
    void expiryResendAndDeliveryFailureNeverExposeOrAcceptOldTokens() throws Exception {
        var c = create();
        var w = c.path("enterprise");
        var a = c.path("administrator");
        var sent =
                body(
                        call(
                                        post(personnel(w, a) + "/setup-delivery"),
                                        admin,
                                        Map.of("version", a.path("version").asLong()))
                                .andExpect(status().isOk())
                                .andReturn());
        String old = delivered;
        var queued =
                body(
                        call(
                                        post(personnel(w, a) + "/setup-request"),
                                        admin,
                                        Map.of("version", sent.path("version").asLong()))
                                .andExpect(status().isOk())
                                .andReturn());
        setup(old).andExpect(status().isBadRequest());
        doThrow(
                        new org.springframework.web.server.ResponseStatusException(
                                org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                                "Synthetic mail outage"))
                .when(mail)
                .send(any(), any(), any());
        call(
                        post(personnel(w, a) + "/setup-delivery"),
                        admin,
                        Map.of("version", queued.path("version").asLong()))
                .andExpect(status().isServiceUnavailable());
        assertThat(
                        accounts.findById(UUID.fromString(a.path("id").asText()))
                                .orElseThrow()
                                .getDeliveryStatus())
                .isEqualTo("PENDING");
        doAnswer(
                        i -> {
                            delivered = i.getArgument(2);
                            return null;
                        })
                .when(mail)
                .send(any(), any(), any());
        call(
                        post(personnel(w, a) + "/setup-delivery"),
                        admin,
                        Map.of("version", queued.path("version").asLong()))
                .andExpect(status().isOk());
        now = now.plus(Duration.ofHours(24));
        setup(delivered).andExpect(status().isBadRequest());
    }

    @Test
    void onlyAssignedStaffCanProvisionAndAdminCanImmediatelyLockExistingSessions()
            throws Exception {
        var c = create();
        var w = c.path("enterprise");
        var a = c.path("administrator");
        String path = "/api/v1/workspaces/" + w.path("id").asText() + "/personnel";
        assignments.saveAndFlush(
                new StaffAssignment(UUID.fromString(w.path("id").asText()), staffId));
        var payload =
                Map.of(
                        "username",
                        "operator",
                        "displayName",
                        "Synthetic Operator",
                        "contactEmail",
                        "person@example.test",
                        "role",
                        "OPERATOR",
                        "confirmationReference",
                        "Confirmed list",
                        "requester",
                        "Synthetic enterprise contact");
        call(post(path), outsider, payload).andExpect(status().isNotFound());
        call(post(path), admin, payload).andExpect(status().isForbidden());
        var member =
                body(call(post(path), staff, payload).andExpect(status().isCreated()).andReturn());
        call(
                        post(path + "/" + member.path("id").asText() + "/setup-delivery"),
                        staff,
                        Map.of("version", member.path("version").asLong()))
                .andExpect(status().isOk());
        setup(delivered).andExpect(status().isOk());
        String operatorToken =
                body(login(member.path("loginName").asText(), w.path("workspaceKey").asText())
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("accessToken")
                        .asText();
        call(
                        post(personnel(w, a) + "/setup-delivery"),
                        admin,
                        Map.of("version", a.path("version").asLong()))
                .andExpect(status().isOk());
        setup(delivered).andExpect(status().isOk());
        String sme =
                body(login(a.path("loginName").asText(), w.path("workspaceKey").asText())
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("accessToken")
                        .asText();
        var current = accounts.findById(UUID.fromString(member.path("id").asText())).orElseThrow();
        call(
                        patch(path + "/" + member.path("id").asText()),
                        sme,
                        Map.of(
                                "version",
                                current.getVersion(),
                                "lock",
                                true,
                                "confirmationReference",
                                "Access revoked"))
                .andExpect(status().isOk());
        mvc.perform(get("/api/v1/auth/session").header("Authorization", "Bearer " + operatorToken))
                .andExpect(status().isUnauthorized());
        login(member.path("loginName").asText(), w.path("workspaceKey").asText())
                .andExpect(status().isUnauthorized());
        call(post(personnel(w, a) + "/setup-request"), staff, Map.of("version", 0))
                .andExpect(status().isForbidden());
    }

    @Test
    void concurrentDuplicateCreationHasOneWinnerAndReservedKeysCannotProvision() throws Exception {
        var request = request();
        var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            Callable<Integer> run =
                    () -> {
                        start.await();
                        return call(post("/api/v1/workspaces"), admin, request)
                                .andReturn()
                                .getResponse()
                                .getStatus();
                    };
            var first = pool.submit(run);
            var second = pool.submit(run);
            start.countDown();
            assertThat(List.of(first.get(20, TimeUnit.SECONDS), second.get(20, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(201, 409);
        }
        request.put("workspaceKey", "api");
        call(post("/api/v1/workspaces"), admin, request).andExpect(status().isConflict());
        call(post("/api/v1/workspaces"), staff, request()).andExpect(status().isForbidden());
        var invalid = request();
        invalid.remove("adminDeliveryEmail");
        call(post("/api/v1/workspaces"), admin, invalid).andExpect(status().isBadRequest());
    }

    @Test
    void administratorReplacementRetainsOldAccessOnDeliveryFailureAndRevokesItOnSuccess()
            throws Exception {
        var c = create();
        var w = c.path("enterprise");
        var a = c.path("administrator");
        UUID old = UUID.fromString(a.path("id").asText());
        call(
                        post(personnel(w, a) + "/setup-delivery"),
                        admin,
                        Map.of("version", a.path("version").asLong()))
                .andExpect(status().isOk());
        setup(delivered).andExpect(status().isOk());
        String oldToken =
                body(login(a.path("loginName").asText(), w.path("workspaceKey").asText())
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("accessToken")
                        .asText();
        String path =
                "/api/v1/workspaces/"
                        + w.path("id").asText()
                        + "/personnel/administrator-replacement";
        var request =
                Map.of(
                        "previousAdminId",
                        old,
                        "version",
                        accounts.findById(old).orElseThrow().getVersion(),
                        "username",
                        "replacement",
                        "displayName",
                        "New synthetic administrator",
                        "deliveryEmail",
                        "replacement@example.test",
                        "confirmationReference",
                        "Confirmed administrator replacement");
        call(post(path), staff, request).andExpect(status().isForbidden());
        doThrow(
                        new org.springframework.web.server.ResponseStatusException(
                                org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                                "Synthetic mail outage"))
                .when(mail)
                .send(any(), any(), any());
        call(post(path), admin, request).andExpect(status().isServiceUnavailable());
        assertThat(accounts.findById(old).orElseThrow().isEnabled()).isTrue();
        assertThat(
                        accounts.existsByLoginName(
                                "replacement@" + w.path("workspaceKey").asText() + ".fg"))
                .isFalse();
        mvc.perform(get("/api/v1/auth/session").header("Authorization", "Bearer " + oldToken))
                .andExpect(status().isOk());
        doAnswer(
                        i -> {
                            delivered = i.getArgument(2);
                            return null;
                        })
                .when(mail)
                .send(any(), any(), any());
        var replaced =
                body(call(post(path), admin, request).andExpect(status().isOk()).andReturn());
        mvc.perform(get("/api/v1/auth/session").header("Authorization", "Bearer " + oldToken))
                .andExpect(status().isUnauthorized());
        setup(delivered).andExpect(status().isOk());
        login(replaced.path("loginName").asText(), w.path("workspaceKey").asText())
                .andExpect(status().isOk());
    }

    private Map<String, Object> request() {
        String id = UUID.randomUUID().toString();
        var r = new HashMap<String, Object>();
        r.put("workspaceKey", "business-" + id);
        r.put("enterpriseName", "Synthetic enterprise " + id);
        r.put("contactName", "Contact");
        r.put("contactEmail", "enterprise@example.test");
        r.put("contactPhone", "+84901234567");
        r.put("adminUsername", "admin");
        r.put("adminName", "Synthetic SME");
        r.put("adminDeliveryEmail", "administrator@example.test");
        return r;
    }

    private JsonNode create() throws Exception {
        return body(
                call(post("/api/v1/workspaces"), admin, request())
                        .andExpect(status().isCreated())
                        .andReturn());
    }

    private String personnel(JsonNode w, JsonNode a) {
        return "/api/v1/workspaces/"
                + w.path("id").asText()
                + "/personnel/"
                + a.path("id").asText();
    }

    private ResultActions setup(String token) throws Exception {
        return mvc.perform(
                post("/api/v1/auth/setup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                                json.writeValueAsString(
                                        Map.of(
                                                "token",
                                                token,
                                                "password",
                                                PASSWORD,
                                                "confirmation",
                                                PASSWORD))));
    }

    private ResultActions login(String name, String key) throws Exception {
        return mvc.perform(
                post("/api/v1/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(
                                json.writeValueAsString(
                                        new LoginRequest(
                                                name,
                                                PASSWORD,
                                                LoginRequest.Portal.ENTERPRISE,
                                                key))));
    }

    private ResultActions call(MockHttpServletRequestBuilder request, String token, Object body)
            throws Exception {
        return mvc.perform(
                request.header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)));
    }

    private JsonNode body(MvcResult r) throws Exception {
        return json.readTree(r.getResponse().getContentAsString());
    }

    private String platform(Role role) throws Exception {
        var a = new Account("platform-" + UUID.randomUUID(), HASH, role, null, null);
        a.changePassword(HASH);
        accounts.saveAndFlush(a);
        return body(mvc.perform(
                                post("/api/v1/auth/login")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                json.writeValueAsString(
                                                        new LoginRequest(
                                                                a.getLoginName(),
                                                                PASSWORD,
                                                                LoginRequest.Portal.PLATFORM,
                                                                null))))
                        .andExpect(status().isOk())
                        .andReturn())
                .path("accessToken")
                .asText();
    }
}
