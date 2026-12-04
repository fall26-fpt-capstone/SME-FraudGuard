package com.fraudguard;

import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fraudguard.auth.dto.request.LoginRequest;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.entity.Account;
import com.fraudguard.auth.repository.AccountRepository;
import com.fraudguard.workspace.entity.Workspace;
import com.fraudguard.workspace.repository.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.*;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
class ConsultationRequestIT {
    private static final String PATH = "/api/v1/consultation-requests";
    private static final String PASSWORD = "Synthetic-contact-password-123";
    private static final String HASH = new BCryptPasswordEncoder(4).encode(PASSWORD);
    @Container @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AccountRepository accounts;
    @Autowired WorkspaceRepository workspaces;
    @Autowired ConsultationRequestRepository requests;
    private String admin;

    @BeforeEach
    void prepareIsolatedDatabase() throws Exception {
        requests.deleteAll();
        admin = token(Role.PLATFORM_ADMIN, true);
    }

    @Test
    void publicIntakePersistsNormalizedDataAndAdminCompletesFollowUpWithoutOverwritingAttribution() throws Exception {
        ObjectNode body = valid();
        body.put("enterpriseName", "  Synthetic enterprise  ").put("contactEmail", "  contact@example.org  ")
                .put("contactPhone", " ").put("website", " https://example.org/contact ").put("message", " First line\nSecond line ");
        JsonNode receipt = submit(body, 201);
        assertThat(receipt.size()).isEqualTo(3);
        assertThat(receipt.path("status").asText()).isEqualTo("PENDING");
        String id = receipt.path("id").asText();
        JsonNode initial = detail(id, admin);
        assertThat(initial.path("enterpriseName").asText()).isEqualTo("Synthetic enterprise");
        assertThat(initial.path("contactEmail").asText()).isEqualTo("contact@example.org");
        assertThat(initial.path("contactPhone").isNull()).isTrue();
        assertThat(initial.path("message").asText()).isEqualTo("First line\nSecond line");
        assertThat(initial.path("consultedBy").isNull()).isTrue();
        JsonNode consulted = mark(id, 0, admin, 200);
        assertThat(consulted.path("version").asLong()).isEqualTo(1);
        assertThat(consulted.path("status").asText()).isEqualTo("CONSULTED");
        assertThat(consulted.path("consultedBy").asText()).isEqualTo(subject(admin).toString());
        assertThat(consulted.path("consultedAt").asText()).isNotBlank();
        assertThat(mark(id, 1, token(Role.PLATFORM_ADMIN, true), 200)).isEqualTo(consulted);
        mark(id, 0, admin, 409);
        assertThat(detail(id, admin)).isEqualTo(consulted);
        assertThat(requests.count()).isEqualTo(1);
    }

    @Test
    void acceptsEmailOrPhoneAndOptionalWebsiteWithoutCreatingEnterpriseAccounts() throws Exception {
        long workspaceCount = workspaces.count();
        long accountCount = accounts.count();
        submit(valid().putNull("contactEmail").put("contactPhone", "+84 901 234 567").putNull("website"), 201);
        submit(valid().put("website", "example.org/contact"), 201);
        submit(valid(), 201);
        assertThat(requests.count()).isEqualTo(3);
        assertThat(workspaces.count()).isEqualTo(workspaceCount);
        assertThat(accounts.count()).isEqualTo(accountCount);
    }

    @Test
    void rejectsInvalidContactsPayloadsAndClientSuppliedWorkflowFieldsWithoutWriting() throws Exception {
        for (ObjectNode body : List.of(
                valid().putNull("contactEmail").put("contactPhone", " "),
                valid().put("contactEmail", "no-at-sign"), valid().put("contactEmail", "a..b@example.org"),
                valid().put("contactPhone", "1234567"), valid().put("contactPhone", "1234567890123456"),
                valid().put("contactPhone", "+84abc901234567"), valid().put("website", "javascript:alert(1)"),
                valid().put("website", "https://user:pass@example.org"), valid().put("website", "https://127.0.0.1"),
                valid().put("website", "https://exa mple.org"), valid().put("website", "ftp://example.org"),
                valid().put("enterpriseName", " "), valid().put("contactName", " "), valid().put("message", "\n"),
                valid().put("status", "CONSULTED"), valid().put("version", 0),
                valid().put("consultedBy", UUID.randomUUID().toString()))) {
            submit(body, 400);
        }
        mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content("{bad"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content("null"))
                .andExpect(status().isBadRequest());
        assertThat(requests.count()).isZero();
    }

    @Test
    void enforcesFieldLengthBoundaries() throws Exception {
        ObjectNode maximum = valid().put("enterpriseName", "e".repeat(255)).put("contactName", "n".repeat(120))
                .put("message", "m".repeat(2000))
                .put("website", "example.org/" + "a".repeat(243));
        submit(maximum, 201);
        for (var field : Map.of("enterpriseName", 255, "contactName", 120, "contactEmail", 254,
                "contactPhone", 40, "website", 255, "message", 2000).entrySet()) {
            submit(valid().put(field.getKey(), "x".repeat(field.getValue() + 1)), 400);
        }
        assertThat(requests.count()).isEqualTo(1);
    }

    @Test
    void listsNewestFirstFiltersStatusAndRejectsInvalidPagination() throws Exception {
        String first = submit(valid().put("enterpriseName", "First"), 201).path("id").asText();
        String second = submit(valid().put("enterpriseName", "Second"), 201).path("id").asText();
        mark(first, 0, admin, 200);
        mvc.perform(get(PATH).header("Authorization", "Bearer " + admin).param("size", "1"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.items[0].id").value(second)).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.totalPages").value(2));
        mvc.perform(get(PATH).header("Authorization", "Bearer " + admin).param("status", "CONSULTED"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(first))
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(PATH).header("Authorization", "Bearer " + admin).param("status", "PENDING"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(second));
        mvc.perform(get(PATH).header("Authorization", "Bearer " + admin).param("page", "100"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        for (String[] param : List.of(new String[]{"page", "-1"}, new String[]{"size", "0"},
                new String[]{"size", "101"}, new String[]{"page", "2147483647"},
                new String[]{"status", "UNKNOWN"}, new String[]{"page", "text"})) {
            mvc.perform(get(PATH).header("Authorization", "Bearer " + admin).param(param[0], param[1]))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test
    void protectsEveryAdministrativeOperationIncludingMissingIdsAndSetupAccounts() throws Exception {
        String id = submit(valid(), 201).path("id").asText();
        for (String path : List.of(PATH, PATH + "/" + id)) {
            mvc.perform(get(path)).andExpect(status().isUnauthorized());
        }
        mvc.perform(post(PATH + "/" + id + "/consulted").contentType(MediaType.APPLICATION_JSON).content("{\"version\":0}"))
                .andExpect(status().isUnauthorized());
        for (String denied : List.of(token(Role.IMPLEMENTATION_STAFF, true), token(Role.SME_ADMIN, true),
                token(Role.OPERATOR, true), token(Role.INVESTIGATOR, true), token(Role.PLATFORM_ADMIN, false))) {
            for (String target : List.of(id, UUID.randomUUID().toString())) {
                mvc.perform(get(PATH + "/" + target).header("Authorization", "Bearer " + denied))
                        .andExpect(status().isForbidden());
                mark(target, 0, denied, 403);
            }
            mvc.perform(get(PATH).header("Authorization", "Bearer " + denied)).andExpect(status().isForbidden());
        }
        mvc.perform(get(PATH + "/" + UUID.randomUUID()).header("Authorization", "Bearer " + admin))
                .andExpect(status().isNotFound());
        mark(UUID.randomUUID().toString(), 0, admin, 404);
        mvc.perform(get(PATH + "/invalid").header("Authorization", "Bearer " + admin)).andExpect(status().isBadRequest());
        for (String body : List.of("{}", "{\"version\":-1}", "{\"version\":0,\"status\":\"PENDING\"}")) {
            mvc.perform(post(PATH + "/" + id + "/consulted").header("Authorization", "Bearer " + admin)
                    .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isBadRequest());
        }
        mvc.perform(delete(PATH + "/" + id).header("Authorization", "Bearer " + admin))
                .andExpect(status().isMethodNotAllowed());
        Account disabled = accounts.findById(subject(admin)).orElseThrow();
        ReflectionTestUtils.setField(disabled, "enabled", false);
        accounts.saveAndFlush(disabled);
        mvc.perform(get(PATH).header("Authorization", "Bearer " + admin)).andExpect(status().isUnauthorized());
        mark(id, 0, admin, 401);
    }

    @Test
    void concurrentAdminsCannotOverwriteTheFirstFollowUp() throws Exception {
        String id = submit(valid(), 201).path("id").asText();
        String otherAdmin = token(Role.PLATFORM_ADMIN, true);
        CountDownLatch start = new CountDownLatch(1);
        try (ExecutorService executor = Executors.newFixedThreadPool(2)) {
            List<Future<Integer>> results = new ArrayList<>();
            for (String token : List.of(admin, otherAdmin)) {
                results.add(executor.submit(() -> {
                    if (!start.await(10, TimeUnit.SECONDS)) { throw new IllegalStateException("Test start timed out"); }
                    return mvc.perform(post(PATH + "/" + id + "/consulted").header("Authorization", "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON).content("{\"version\":0}"))
                            .andReturn().getResponse().getStatus();
                }));
            }
            start.countDown();
            assertThat(List.of(results.get(0).get(15, TimeUnit.SECONDS), results.get(1).get(15, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        }
        JsonNode saved = detail(id, admin);
        assertThat(saved.path("version").asLong()).isEqualTo(1);
        assertThat(saved.path("consultedBy").asText()).isIn(subject(admin).toString(), subject(otherAdmin).toString());
    }

    private ObjectNode valid() {
        return json.createObjectNode().put("enterpriseName", "Synthetic enterprise").put("contactName", "Synthetic contact")
                .put("contactEmail", "contact@example.org").putNull("contactPhone").putNull("website").put("message", "Please advise");
    }

    private JsonNode submit(ObjectNode body, int expectedStatus) throws Exception {
        var result = mvc.perform(post(PATH).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().is(expectedStatus));
        if (expectedStatus == 201) {
            result.andExpect(header().string("Cache-Control", "no-store"))
                    .andExpect(header().exists("Location"));
        }
        return json.readTree(result.andReturn().getResponse().getContentAsString());
    }

    private JsonNode detail(String id, String token) throws Exception {
        return json.readTree(mvc.perform(get(PATH + "/" + id).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andReturn().getResponse().getContentAsString());
    }

    private JsonNode mark(String id, long version, String token, int expectedStatus) throws Exception {
        String body = mvc.perform(post(PATH + "/" + id + "/consulted").header("Authorization", "Bearer " + token)
                .contentType(MediaType.APPLICATION_JSON).content("{\"version\":" + version + "}"))
                .andExpect(status().is(expectedStatus)).andReturn().getResponse().getContentAsString();
        return body.isBlank() ? null : json.readTree(body);
    }

    private UUID subject(String token) throws Exception {
        return UUID.fromString(json.readTree(Base64.getUrlDecoder().decode(token.split("\\.")[1])).path("sub").asText());
    }

    private String token(Role role, boolean ready) throws Exception {
        String key = role.isPlatformRole() ? null : "consult-" + UUID.randomUUID();
        Workspace workspace = key == null ? null : workspaces.saveAndFlush(
                new Workspace(key, "Synthetic " + key, "Contact", "contact@example.org", null));
        Account account = new Account("consult-" + UUID.randomUUID(), HASH, role, workspace == null ? null : workspace.getId(), key);
        if (ready) { account.changePassword(HASH); }
        accounts.saveAndFlush(account);
        var request = new LoginRequest(account.getLoginName(), PASSWORD,
                role.isPlatformRole() ? LoginRequest.Portal.PLATFORM : LoginRequest.Portal.ENTERPRISE, key);
        return json.readTree(mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(request))).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString()).path("accessToken").asText();
    }
}
