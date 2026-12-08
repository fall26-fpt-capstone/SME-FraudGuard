package com.fraudguard;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.*;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.entity.Account;
import com.fraudguard.auth.repository.AccountRepository;
import com.fraudguard.integration.ai.service.AiClassifier;
import com.fraudguard.integration.ai.service.impl.HttpAiClassifier;
import com.fraudguard.integration.email.service.SetupMailSender;
import com.fraudguard.investigation.dto.request.CaseRequests.Conclusion;

import org.junit.jupiter.api.*;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;

import java.net.URI;
import java.nio.file.*;
import java.net.http.*;
import java.time.*;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;

/** Real HTTP journeys; only external AI/mail are replaced, platform identities are seeded. */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {
            "data.encryption-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
            "data.identity-key=AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE="
        })
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
class BusinessJourneyIT {
    private static final String PASSWORD = "Synthetic-journey-password-123";

    @Container @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @LocalServerPort int port;
    @Autowired ObjectMapper json;
    @Autowired AccountRepository accounts;
    @MockBean SetupMailSender mail;
    @MockBean AiClassifier ai;
    private final HttpClient client =
            HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    private final Map<String, String> delivered = new ConcurrentHashMap<>();
    private String admin, staff, sme, operator, investigator, workspace, key, investigatorId;

    @BeforeEach
    void prepare() throws Exception {
        when(ai.classify(any())).thenReturn(Optional.empty());
        doAnswer(
                        i -> {
                            delivered.put(i.getArgument(1), i.getArgument(2));
                            return null;
                        })
                .when(mail)
                .send(any(), any(), any());
        admin = platform(Role.PLATFORM_ADMIN);
        staff = platform(Role.IMPLEMENTATION_STAFF);
    }

    @ParameterizedTest
    @EnumSource(Conclusion.class)
    void subscriptionJourneyFromProvisioningToOperatorConclusion(Conclusion conclusion)
            throws Exception {
        onboard(true);
        String time = Instant.now().toString();
        var receipt = submit("payment-1", time, "900000", 200);
        assertThat(receipt.path("detection").path("source").asText()).isEqualTo("RULE_FALLBACK");
        assertThat(receipt.path("detection").path("outcome").asText()).isEqualTo("ABNORMAL");
        String tx = receipt.path("id").asText();
        assertThat(submit("payment-1", time, "900000.00", 200).path("duplicate").asBoolean())
                .isTrue();
        submit("payment-1", time, "900001", 409);
        var redacted = api("GET", "/transactions/" + tx, operator, null, 200);
        assertThat(redacted.path("values").path("contact").asText()).isEqualTo("[REDACTED]");
        api("GET", "/transactions/" + tx, sme, null, 403);
        api("POST", "/transactions/" + tx + "/recover-ai", operator, Map.of(), 503);
        when(ai.classify(any()))
                .thenReturn(Optional.of(new AiClassifier.Result(true, "synthetic-e2e-v1")));
        api("POST", "/transactions/" + tx + "/recover-ai", operator, Map.of(), 200);
        api("POST", "/transactions/" + tx + "/recover-ai", operator, Map.of(), 200);
        var alerts = api("GET", "/alerts", operator, null, 200).path("items");
        assertThat(alerts.size()).isEqualTo(2);
        String alert = "";
        for (var item : alerts)
            if (item.path("source").asText().equals("AI")) alert = item.path("id").asText();
        assertThat(alert).isNotBlank();
        var c =
                api(
                        "POST",
                        "/cases",
                        operator,
                        Map.of(
                                "title",
                                "HTTP journey",
                                "description",
                                "Synthetic evidence",
                                "alertIds",
                                List.of(alert)),
                        201);
        String casePath = "/cases/" + c.path("id").asText();
        c =
                api(
                        "POST",
                        casePath + "/assignment",
                        operator,
                        Map.of(
                                "version",
                                c.path("version").asLong(),
                                "investigatorId",
                                investigatorId,
                                "note",
                                "Assigned via HTTP"),
                        200);
        api(
                "POST",
                casePath + "/reports",
                investigator,
                Map.of(
                        "version",
                        c.path("version").asLong(),
                        "findings",
                        "Synthetic investigation findings",
                        "proposedConclusion",
                        conclusion),
                200);
        c = api("GET", casePath, operator, null, 200);
        api(
                "POST",
                casePath + "/review",
                investigator,
                Map.of(
                        "version",
                        c.path("version").asLong(),
                        "approved",
                        true,
                        "conclusion",
                        conclusion,
                        "note",
                        "Forbidden reviewer"),
                403);
        c =
                api(
                        "POST",
                        casePath + "/review",
                        operator,
                        Map.of(
                                "version",
                                c.path("version").asLong(),
                                "approved",
                                true,
                                "conclusion",
                                conclusion,
                                "note",
                                "Operator decision"),
                        200);
        assertThat(c.path("status").asText()).isEqualTo("CLOSED");
        assertThat(c.path("conclusion").asText()).isEqualTo(conclusion.name());
        assertThat(api("GET", casePath + "/reports", sme, null, 200).size()).isEqualTo(1);
        var exported =
                http(
                        "GET",
                        "/reporting/cases/" + c.path("id").asText() + "/export.csv",
                        operator,
                        null,
                        null,
                        200);
        assertThat(exported.body())
                .contains(conclusion.name(), "Synthetic investigation findings")
                .doesNotContain("PRIVATE-CONTACT");
        assertThat(
                        api("GET", "/reporting/overview", operator, null, 200)
                                .path("transactions")
                                .asLong())
                .isEqualTo(1);
        assertThat(
                        api("GET", "/notifications", investigator, null, 200)
                                .path("totalElements")
                                .asLong())
                .isPositive();
        assertThat(api("GET", "/audit-events", sme, null, 200).toString())
                .doesNotContain("PRIVATE-CONTACT", "Synthetic investigation findings");
        api("GET", casePath, staff, null, 403);
    }

    @Test
    void freeJourneyDeduplicatesWebhookAndCsvAndRevokesSender() throws Exception {
        onboard(false);
        String time = Instant.now().toString();
        var receipt = submit("free-1", time, "900000", 200);
        assertThat(receipt.path("detection").path("source").asText()).isEqualTo("RULE");
        var batch =
                api(
                        "POST",
                        "/imports/csv",
                        operator,
                        Map.of(
                                "csv",
                                "Id,Time,Total,Contact\nfree-1,"
                                        + time
                                        + ",900000,PRIVATE-CONTACT\nfree-2,"
                                        + time
                                        + ",100,PRIVATE-CONTACT\n",
                                "idColumn",
                                "Id",
                                "timeColumn",
                                "Time"),
                        200);
        assertThat(batch.path("accepted").asInt()).isEqualTo(1);
        assertThat(batch.path("duplicates").asInt()).isEqualTo(1);
        assertThat(batch.path("errors").asInt()).isZero();
        assertThat(api("GET", "/reporting/overview", sme, null, 200).path("transactions").asLong())
                .isEqualTo(2);
        verifyNoInteractions(ai);
        var keys = api("GET", workspace + "/ingestion-keys", staff, null, 200);
        api(
                "POST",
                workspace + "/ingestion-keys/" + keys.get(0).path("id").asText() + "/revoke",
                staff,
                Map.of(),
                204);
        submit("free-3", time, "100", 401);
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "FG_POWER_AI_SMOKE", matches = "true")
    void electricityCsvUsesRealCheckpointThenAdminDisablesAndRecovers() throws Exception {
        var provider = new HttpAiClassifier(json, true, System.getenv("FG_POWER_AI_URL"),
                System.getenv("FG_POWER_AI_TOKEN"), 3000);
        when(ai.connection()).thenAnswer(i -> provider.connection());
        when(ai.classify(any())).thenAnswer(i -> provider.classify(i.getArgument(0)));
        assertThat(provider.connection().available()).isTrue();
        onboard(true, true);
        String path = "/platform/ai-connection";
        var current = api("GET", path, admin, null, 200);
        api("PUT", path, admin, Map.of("enabled", true, "version", current.path("version").asLong()), 200);
        var first = api("POST", "/imports/csv", operator,
                Map.of("csv", powerCsv("real-ai"), "idColumn", "reading_id", "timeColumn", "occurred_at"), 200);
        assertThat(first.path("accepted").asInt()).isEqualTo(2);
        var txs = api("GET", "/transactions", operator, null, 200).path("items");
        Set<String> outcomes = new HashSet<>();
        for (var tx : txs) {
            var detail = api("GET", "/transactions/" + tx.path("id").asText(), operator, null, 200);
            assertThat(detail.path("attempts").get(0).path("source").asText()).isEqualTo("AI");
            outcomes.add(detail.path("attempts").get(0).path("outcome").asText());
        }
        assertThat(outcomes).containsExactlyInAnyOrder("NORMAL", "ABNORMAL");
        current = api("GET", path, admin, null, 200);
        var disabled = api("PUT", path, admin,
                Map.of("enabled", false, "version", current.path("version").asLong()), 200);
        try {
            clearInvocations(ai);
            var second = api("POST", "/imports/csv", operator,
                    Map.of("csv", powerCsv("real-fallback"), "idColumn", "reading_id", "timeColumn", "occurred_at"), 200);
            assertThat(second.path("accepted").asInt()).isEqualTo(2);
            String id = second.path("rows").get(1).path("transactionId").asText();
            var detail = api("GET", "/transactions/" + id, operator, null, 200);
            assertThat(detail.path("attempts").get(0).path("source").asText()).isEqualTo("RULE_FALLBACK");
            api("POST", "/transactions/" + id + "/recover-ai", operator, Map.of(), 503);
            verify(ai, never()).classify(any());
            api("PUT", path, admin, Map.of("enabled", true, "version", disabled.path("version").asLong()), 200);
            for (int i = 0; i < 2; i++) api("POST", "/transactions/" + id + "/recover-ai", operator, Map.of(), 200);
            detail = api("GET", "/transactions/" + id, operator, null, 200);
            assertThat(detail.path("attempts").size()).isEqualTo(2);
            assertThat(detail.path("attempts").get(1).path("source").asText()).isEqualTo("AI");
            assertThat(detail.path("attempts").get(1).path("modelVersion").asText()).startsWith("pd-btcn-");
        } finally {
            current = api("GET", path, admin, null, 200);
            api("PUT", path, admin, Map.of("enabled", true, "version", current.path("version").asLong()), 200);
        }
    }

    private String powerCsv(String prefix) {
        String time = Instant.now().toString();
        String result = "reading_id,occurred_at,power_demand,power_window,power_index\n";
        for (int value : List.of(1000, 3000))
            result += prefix + "-" + value + "," + time + "," + value + ",\""
                    + Collections.nCopies(16, value) + "\",15\n";
        return result;
    }

    private void onboard(boolean subscription) throws Exception {
        onboard(subscription, false);
    }

    private void onboard(boolean subscription, boolean power) throws Exception {
        String workspaceKey = "journey-" + UUID.randomUUID();
        var created =
                api(
                        "POST",
                        "/workspaces",
                        admin,
                        Map.of(
                                "enterpriseName",
                                "Synthetic HTTP enterprise " + workspaceKey,
                                "workspaceKey",
                                workspaceKey,
                                "contactName",
                                "Synthetic contact",
                                "contactEmail",
                                "contact@example.test",
                                "contactPhone",
                                "0900000000",
                                "adminUsername",
                                "owner",
                                "adminName",
                                "Synthetic owner",
                                "adminDeliveryEmail",
                                "owner@example.test"),
                        201);
        workspace = "/workspaces/" + created.path("enterprise").path("id").asText();
        sme = setup(created.path("administrator"), admin, workspaceKey);
        api(
                "POST",
                workspace + "/staff-assignments",
                admin,
                Map.of(
                        "staffId",
                        subject(staff),
                        "version",
                        created.path("enterprise").path("version").asLong()),
                200);
        api(
                "POST",
                workspace + "/specification",
                sme,
                Map.of("businessSpecification", "Review large payments"),
                201);
        var op = personnel("operator", "OPERATOR");
        operator = setup(op, staff, workspaceKey);
        var inv = personnel("investigator", "INVESTIGATOR");
        investigatorId = inv.path("id").asText();
        investigator = setup(inv, staff, workspaceKey);
        var definition =
                json.readTree(
                        """
{"fields":[{"name":"amount","type":"NUMBER","required":true,"sensitive":false},{"name":"contact","type":"STRING","required":false,"sensitive":true}],
 "jsonMapping":[{"target":"amount","source":"/total","transform":"DECIMAL"},{"target":"contact","source":"/contact","transform":"TRIM"}],
 "csvMapping":[{"target":"amount","source":"Total","transform":"DECIMAL"},{"target":"contact","source":"Contact","transform":"TRIM"}],
 "rules":[{"id":"large","name":"Large payment","description":"Review amount","enabled":true,"logic":"AND","conditions":[{"field":"amount","operator":"GTE","value":800000}]}]}
""");
        if (power) definition = json.readTree(Files.readString(Path.of("../ai-service/power-configuration.json")));
        api(
                "PUT",
                workspace + "/configuration/draft",
                staff,
                Map.of("definition", definition),
                200);
        var jt =
                api(
                        "POST",
                        workspace + "/configuration/tests",
                        staff,
                        Map.of(
                                "version",
                                0,
                                "channel",
                                "JSON",
                                "rows",
                                power ? List.of(
                                        Map.of("power_demand", 1000, "power_index", 15, "power_window", Collections.nCopies(16, 1000).toString()),
                                        Map.of("power_demand", 3000, "power_index", 15, "power_window", Collections.nCopies(16, 3000).toString()))
                                      : List.of(Map.of("total", "100"), Map.of("total", "800000")),
                                "expected",
                                List.of("NORMAL", "ABNORMAL")),
                        200);
        var ct =
                api(
                        "POST",
                        workspace + "/configuration/tests",
                        staff,
                        Map.of(
                                "version",
                                0,
                                "channel",
                                "CSV",
                                "csv",
                                power ? powerCsv("configuration-sample") : "Total,Contact\n100,\n800000,\n",
                                "expected",
                                List.of("NORMAL", "ABNORMAL")),
                        200);
        var release =
                api(
                        "POST",
                        workspace + "/configuration/releases",
                        staff,
                        Map.of(
                                "version",
                                0,
                                "jsonTestId",
                                jt.path("receipt").path("id").asText(),
                                "csvTestId",
                                ct.path("receipt").path("id").asText(),
                                "reviewNote",
                                "HTTP review",
                                "approved",
                                true),
                        200);
        api(
                "POST",
                workspace + "/configuration/releases/" + release.path("id").asText() + "/readiness",
                staff,
                Map.of("confirmationReference", "Synthetic acceptance", "reviewed", true),
                200);
        var offer =
                api(
                        "POST",
                        "/plan-offers",
                        admin,
                        Map.of(
                                "name",
                                "HTTP offer " + UUID.randomUUID(),
                                "description",
                                "Synthetic offer",
                                "planType",
                                subscription ? "SUBSCRIPTION" : "FREE",
                                "monthlyPrice",
                                subscription ? 10000 : 0,
                                "annualPrice",
                                subscription ? 100000 : 0,
                                "currency",
                                "VND",
                                "taxTreatment",
                                "Synthetic tax",
                                "available",
                                true),
                        201);
        var allocation = new HashMap<String, Object>();
        allocation.put("offerId", offer.path("id").asText());
        allocation.put("offerVersion", offer.path("version").asLong());
        allocation.put("period", subscription ? "MONTH" : null);
        api("PUT", workspace + "/initial-plan", admin, allocation, 200);
        var h = api("GET", workspace + "/handover", sme, null, 200);
        var approved =
                api(
                        "POST",
                        workspace + "/handover/review",
                        admin,
                        Map.of(
                                "version",
                                h.path("version").asLong(),
                                "releaseId",
                                release.path("id").asText(),
                                "approved",
                                true),
                        200);
        key =
                api(
                                "POST",
                                workspace + "/ingestion-keys",
                                staff,
                                Map.of("label", "HTTP sender"),
                                201)
                        .path("apiKey")
                        .asText();
        submit("before-activation", Instant.now().toString(), "100", 409);
        api(
                "POST",
                workspace + "/activation",
                sme,
                Map.of(
                        "version",
                        approved.path("version").asLong(),
                        "releaseId",
                        release.path("id").asText(),
                        "accepted",
                        true),
                200);
    }

    private JsonNode personnel(String username, String role) throws Exception {
        return api(
                "POST",
                workspace + "/personnel",
                staff,
                Map.of(
                        "username",
                        username,
                        "displayName",
                        "Synthetic " + username,
                        "contactEmail",
                        username + "@example.test",
                        "role",
                        role,
                        "confirmationReference",
                        "Confirmed HTTP request",
                        "requester",
                        "Synthetic owner"),
                201);
    }

    private String setup(JsonNode account, String sender, String workspaceKey) throws Exception {
        String login = account.path("loginName").asText();
        api(
                "POST",
                workspace + "/personnel/" + account.path("id").asText() + "/setup-delivery",
                sender,
                Map.of("version", account.path("version").asLong()),
                200);
        String token = delivered.remove(login);
        assertThat(token != null).isTrue();
        var body = Map.of("token", token, "password", PASSWORD, "confirmation", PASSWORD);
        var setup = api("POST", "/auth/setup", null, body, 200);
        assertThat(setup.path("workspaceKey").asText()).isEqualTo(workspaceKey);
        assertThat(setup.path("loginPath").asText()).isEqualTo("/login");
        api("POST", "/auth/setup", null, body, 400);
        return login(login, "ENTERPRISE", workspaceKey);
    }

    private String platform(Role role) throws Exception {
        String hash = new BCryptPasswordEncoder(4).encode(PASSWORD);
        var account = new Account("journey-" + UUID.randomUUID(), hash, role, null, null);
        account.changePassword(hash);
        accounts.saveAndFlush(account);
        return login(account.getLoginName(), "PLATFORM", null);
    }

    private String login(String username, String portal, String workspaceKey) throws Exception {
        var body = new HashMap<String, Object>();
        body.put("loginName", username);
        body.put("password", PASSWORD);
        body.put("portal", portal);
        body.put("workspaceKey", workspaceKey);
        var result = api("POST", "/auth/login", null, body, 200);
        if ("ENTERPRISE".equals(portal))
            assertThat(result.path("account").path("mustChangePassword").asBoolean()).isFalse();
        return result.path("accessToken").asText();
    }

    private String subject(String token) throws Exception {
        return json.readTree(Base64.getUrlDecoder().decode(token.split("\\.")[1]))
                .path("sub")
                .asText();
    }

    @Test
    void merchantSetupAndDeliveryUseRealHttpWithoutServerSideShopCredentials() throws Exception {
        onboard(false);
        var issued=api("POST",workspace+"/woocommerce-connections",staff,
                Map.of("label","Native HTTP sender","sourceUrl","https://merchant.example/"),201);
        String id=issued.path("connection").path("id").asText(),secret=issued.path("secret").asText();
        String route="/ingestion/woocommerce/"+id;
        URI endpoint=URI.create("http://127.0.0.1:"+port+"/api/v1"+route);
        var ping=HttpRequest.newBuilder(endpoint).timeout(Duration.ofSeconds(20))
                .header("Content-Type","application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString("webhook_id=123")).build();
        var pingResponse=client.send(ping,HttpResponse.BodyHandlers.ofString());
        assertThat(pingResponse.statusCode()).isEqualTo(200);
        assertThat(parse(pingResponse).path("status").asText()).isEqualTo("PING_ONLY");
        assertThat(api("GET",workspace+"/woocommerce-connections/"+id,sme,null,200).path("state").asText())
                .isEqualTo("REACHABLE_UNVERIFIED");
        byte[] body=json.writeValueAsBytes(Map.of("id",42,"status","completed",
                "date_paid_gmt",LocalDateTime.now(ZoneOffset.UTC).toString(),"total","900000",
                "currency","VND","payment_method","cod"));
        var mac=javax.crypto.Mac.getInstance("HmacSHA256");
        mac.init(new javax.crypto.spec.SecretKeySpec(secret.getBytes(java.nio.charset.StandardCharsets.UTF_8),"HmacSHA256"));
        var delivery=HttpRequest.newBuilder(endpoint).timeout(Duration.ofSeconds(20))
                .header("Content-Type","application/json").header("X-WC-Webhook-Source","https://merchant.example/")
                .header("X-WC-Webhook-Topic","order.updated")
                .header("X-WC-Webhook-Signature",Base64.getEncoder().encodeToString(mac.doFinal(body)))
                .POST(HttpRequest.BodyPublishers.ofByteArray(body)).build();
        assertThat(parse(client.send(delivery,HttpResponse.BodyHandlers.ofString())).path("status").asText())
                .isEqualTo("PROCESSED");
        assertThat(parse(client.send(delivery,HttpResponse.BodyHandlers.ofString())).path("status").asText())
                .isEqualTo("DUPLICATE");
        assertThat(api("GET",workspace+"/woocommerce-connections/"+id,sme,null,200).path("state").asText())
                .isEqualTo("VERIFIED");
        var disabled=api("POST",workspace+"/woocommerce-connections/"+id+"/status",staff,Map.of("version",0,"enabled",false),200);
        assertThat(disabled.path("state").asText()).isEqualTo("DISABLED");
        assertThat(client.send(delivery,HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(404);
        api("GET",workspace+"/woocommerce-connections/"+id,operator,null,403);
    }

    private JsonNode submit(String id, String time, String amount, int status) throws Exception {
        return parse(
                http(
                        "POST",
                        "/ingestion/webhooks",
                        null,
                        key,
                        Map.of(
                                "transactionId",
                                id,
                                "occurredAt",
                                time,
                                "payload",
                                Map.of("total", amount, "contact", "PRIVATE-CONTACT")),
                        status));
    }

    private JsonNode api(String method, String path, String bearer, Object body, int status)
            throws Exception {
        return parse(http(method, path, bearer, null, body, status));
    }

    private JsonNode parse(HttpResponse<String> response) throws Exception {
        return response.body().isBlank() ? json.nullNode() : json.readTree(response.body());
    }

    private HttpResponse<String> http(
            String method, String path, String bearer, String apiKey, Object body, int status)
            throws Exception {
        var request =
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/api/v1" + path))
                        .timeout(Duration.ofSeconds(20));
        if (bearer != null) request.header("Authorization", "Bearer " + bearer);
        if (apiKey != null) request.header("X-API-Key", apiKey);
        request.header("Content-Type", "application/json");
        request.method(
                method,
                body == null
                        ? HttpRequest.BodyPublishers.noBody()
                        : HttpRequest.BodyPublishers.ofString(json.writeValueAsString(body)));
        var response = client.send(request.build(), HttpResponse.BodyHandlers.ofString());
        assertThat(response.statusCode()).as("%s %s HTTP status", method, path).isEqualTo(status);
        return response;
    }
}
