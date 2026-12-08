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
import com.fraudguard.integration.ai.service.AiClassifier;
import com.fraudguard.subscription.dto.response.PlanType;
import com.fraudguard.subscription.entity.PlanOffer;
import com.fraudguard.subscription.repository.PlanOfferRepository;
import com.fraudguard.workspace.entity.*;
import com.fraudguard.workspace.repository.*;

import org.apache.poi.hssf.usermodel.HSSFWorkbook;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;

import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;

@SpringBootTest(
        properties = {
            "data.encryption-key=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
            "data.identity-key=AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE="
        })
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
class OperationalWorkflowIT {
    @Autowired com.fraudguard.detection.repository.AiConnectionEventRepository aiConnectionEvents;
    private static final String PASSWORD = "Synthetic-operational-password-123";
    private static final String HASH = new BCryptPasswordEncoder(4).encode(PASSWORD);

    @Container @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AccountRepository accounts;
    @Autowired WorkspaceRepository workspaces;
    @Autowired StaffAssignmentRepository assignments;
    @Autowired SpecificationRepository specifications;
    @Autowired PlanOfferRepository offers;
    @Autowired OnboardingDocumentRepository documents;
    @MockBean AiClassifier ai;
    @SpyBean com.fraudguard.integration.storage.service.PayloadProtector protector;
    @MockBean Clock clock;
    @MockBean com.fraudguard.integration.email.service.BusinessMailSender businessMail;
    @Autowired com.fraudguard.notification.service.EmailDeliveryService emailDelivery;
    @SpyBean com.fraudguard.ingestion.service.IngestionService ingestion;
    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
    private Instant clockNow;
    Workspace workspace;
    String admin, staff, sme, operator, other, investigator;
    UUID staffId, operatorId;
    JsonNode release;
    private String transactionTime = "2026-12-01T00:00:00Z";
    private String definition =
            """
{"fields":[{"name":"amount","type":"NUMBER","required":true,"sensitive":false},
           {"name":"contact","type":"STRING","required":false,"sensitive":true}],
 "jsonMapping":[{"target":"amount","source":"/total","transform":"DECIMAL"},{"target":"contact","source":"/contact","transform":"TRIM"}],
 "csvMapping":[{"target":"amount","source":"Total","transform":"DECIMAL"},{"target":"contact","source":"Contact","transform":"TRIM"}],
 "rules":[{"id":"large","name":"Large payment","description":"Review the amount","enabled":true,"logic":"AND","conditions":[{"field":"amount","operator":"GTE","value":800000}]}]}
""";

    @BeforeEach
    void prepare() throws Exception {
        clockNow = Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        when(clock.instant()).thenAnswer(i -> clockNow);
        when(clock.getZone()).thenReturn(ZoneOffset.UTC);
        when(ai.classify(any())).thenReturn(Optional.empty());
        String id = UUID.randomUUID().toString();
        workspace =
                workspaces.saveAndFlush(
                        new Workspace(
                                "live-" + id,
                                "Synthetic live " + id,
                                "Contact",
                                "test@example.test",
                                null));
        specifications.saveAndFlush(
                new OnboardingSpecification(workspace.getId(), "Synthetic policy", null, null));
        admin = token(Role.PLATFORM_ADMIN, null);
        staff = token(Role.IMPLEMENTATION_STAFF, null);
        staffId = subject(staff);
        sme = token(Role.SME_ADMIN, workspace);
        operator = token(Role.OPERATOR, workspace);
        operatorId = subject(operator);
        investigator = token(Role.INVESTIGATOR, workspace);
        var w =
                workspaces.saveAndFlush(
                        new Workspace(
                                "other-" + id,
                                "Other live " + id,
                                "Contact",
                                "test@example.test",
                                null));
        other = token(Role.OPERATOR, w);
        assignments.saveAndFlush(new StaffAssignment(workspace.getId(), staffId));
    }

    @Test
    void ruleAlertFollowUpIsVersionedScopedAndRetainsHistory() throws Exception {
        active(false);
        var key = issue();
        submit(key, submission("review-alert", "900000", "SECRET")).andExpect(status().isOk());
        var alert =
                body(mvc.perform(
                                        get("/api/v1/alerts")
                                                .header("Authorization", "Bearer " + operator))
                                .andReturn())
                        .path("items")
                        .get(0);
        String path = "/api/v1/alerts/" + alert.path("id").asText();
        var request = Map.of("version", 0, "flagged", true);
        call(put(path + "/review"), other, request).andExpect(status().isNotFound());
        call(put(path + "/review"), sme, request).andExpect(status().isForbidden());
        call(put(path + "/review"), operator, request)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(1))
                .andExpect(jsonPath("$.flagged").value(true));
        call(put(path + "/review"), operator, request).andExpect(status().isConflict());
        call(put(path + "/review"), operator, Map.of("version", 1, "flagged", true))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.version").value(1));
        mvc.perform(get(path + "/review-history").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(path + "/review-history").header("Authorization", "Bearer " + other))
                .andExpect(status().isNotFound());
    }

    @Test
    void findingsRemainEncryptedAndSeparateFromSubmittedReports() throws Exception {
        active(true);
        var key = issue();
        var alert = aiAlert(key, "notes");
        var c = body(caseCreate(List.of(alert)).andExpect(status().isCreated()).andReturn());
        String id = c.path("id").asText();
        c =
                body(
                        call(
                                        post("/api/v1/cases/" + id + "/assignment"),
                                        operator,
                                        Map.of(
                                                "version",
                                                c.path("version").asLong(),
                                                "investigatorId",
                                                subject(investigator),
                                                "note",
                                                "Assign"))
                                .andExpect(status().isOk())
                                .andReturn());
        String path = "/api/v1/cases/" + id + "/notes";
        long version = c.path("version").asLong();
        var note =
                Map.of(
                        "version",
                        version,
                        "findings",
                        "SYNTHETIC-PRIVATE-FINDINGS",
                        "transactionIds",
                        List.of());
        call(post(path), operator, note).andExpect(status().isConflict());
        call(post(path), sme, note).andExpect(status().isForbidden());
        call(
                        post(path),
                        investigator,
                        Map.of(
                                "version",
                                version,
                                "findings",
                                "test",
                                "transactionIds",
                                List.of(UUID.randomUUID())))
                .andExpect(status().isBadRequest());
        call(post(path), investigator, note)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("INVESTIGATING"));
        call(post(path), investigator, note).andExpect(status().isConflict());
        mvc.perform(
                        get("/api/v1/cases/" + id + "/history")
                                .header("Authorization", "Bearer " + investigator))
                .andExpect(status().isOk())
                .andExpect(
                        content()
                                .string(
                                        org.hamcrest.Matchers.containsString(
                                                "SYNTHETIC-PRIVATE-FINDINGS")));
        assertThat(
                        jdbc.queryForList(
                                        "select protected_note from investigation_events where"
                                                + " case_id=?",
                                        UUID.fromString(id))
                                .toString())
                .doesNotContain("SYNTHETIC-PRIVATE-FINDINGS");
        mvc.perform(
                        get("/api/v1/cases/" + id + "/reports")
                                .header("Authorization", "Bearer " + investigator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void enterpriseReportsPersistCriteriaAndRecheckReadAndExportAccess() throws Exception {
        active(false);
        var key = issue();
        submit(key, submission("report1", "900000", "SECRET")).andExpect(status().isOk());
        var criteria =
                Map.of(
                        "from",
                        clockNow.minusSeconds(60).toString(),
                        "to",
                        clockNow.plusSeconds(60).toString(),
                        "category",
                        "ALL");
        var item =
                body(
                        call(post("/api/v1/reporting/reports"), sme, criteria)
                                .andExpect(status().isCreated())
                                .andExpect(jsonPath("$.counts.acceptedTransactions").value(1))
                                .andExpect(jsonPath("$.status").value("COMPLETED"))
                                .andReturn());
        String path = "/api/v1/reporting/reports/" + item.path("id").asText();
        submit(key, submission("report2", "900000", "SECRET")).andExpect(status().isOk());
        mvc.perform(get(path).header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.counts.acceptedTransactions").value(1));
        mvc.perform(get(path).header("Authorization", "Bearer " + other))
                .andExpect(status().isNotFound());
        mvc.perform(get(path + "/export.csv").header("Authorization", "Bearer " + other))
                .andExpect(status().isNotFound());
        mvc.perform(get(path + "/export.csv").header("Authorization", "Bearer " + sme))
                .andExpect(status().isOk())
                .andExpect(
                        content()
                                .string(
                                        org.hamcrest.Matchers.not(
                                                org.hamcrest.Matchers.containsString("SECRET"))));
        call(post("/api/v1/reporting/reports"), investigator, criteria)
                .andExpect(status().isForbidden());
        call(
                        post("/api/v1/reporting/reports"),
                        sme,
                        Map.of(
                                "from",
                                clockNow.toString(),
                                "to",
                                clockNow.toString(),
                                "category",
                                "ALL"))
                .andExpect(status().isBadRequest());
        call(
                        post("/api/v1/reporting/reports"),
                        sme,
                        Map.of(
                                "from",
                                clockNow.plusSeconds(1).toString(),
                                "to",
                                clockNow.plusSeconds(2).toString(),
                                "category",
                                "DETECTION"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.counts.acceptedTransactions").value(0));
    }

    @Test
    void businessEmailFailuresDoNotRepeatBusinessEffectsAndRetryIsOwned() throws Exception {
        active(false);
        var key = issue();
        submit(key, submission("email1", "900000", "SECRET")).andExpect(status().isOk());
        var n =
                body(mvc.perform(
                                        get("/api/v1/notifications")
                                                .header("Authorization", "Bearer " + operator))
                                .andReturn())
                        .path("items")
                        .get(0);
        UUID id = UUID.fromString(n.path("id").asText());
        String path = "/api/v1/notifications/" + id + "/email";
        doThrow(new IllegalStateException("SECRET provider detail"))
                .when(businessMail)
                .send(any(), any(), any());
        for (int i = 0; i < 5; i++) {
            emailDelivery.dispatch(id);
            clockNow = clockNow.plusSeconds(4000);
        }
        var failed =
                body(
                        mvc.perform(get(path).header("Authorization", "Bearer " + operator))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.status").value("FAILED"))
                                .andExpect(jsonPath("$.attempts").value(5))
                                .andReturn());
        assertThat(failed.toString()).doesNotContain("SECRET");
        call(post(path + "/retry"), other, Map.of("version", failed.path("version").asLong()))
                .andExpect(status().isNotFound());
        call(post(path + "/retry"), operator, Map.of("version", 0))
                .andExpect(status().isConflict());
        call(post(path + "/retry"), operator, Map.of("version", failed.path("version").asLong()))
                .andExpect(status().isOk());
        doNothing().when(businessMail).send(any(), any(), any());
        emailDelivery.dispatch(id);
        emailDelivery.dispatch(id);
        mvc.perform(get(path).header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUBMITTED"));
        mvc.perform(get("/api/v1/transactions").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/v1/notifications").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        verify(businessMail, times(6)).send(any(), eq("ALERT_CREATED"), eq(id));
    }

    @Test
    void investigationEventsQueueEmailsForTheCorrectEnterpriseRecipients() throws Exception {
        active(true);
        String secondOperator = token(Role.OPERATOR, workspace);
        String disabledOperator = token(Role.OPERATOR, workspace);
        var disabled = accounts.findById(subject(disabledOperator)).orElseThrow();
        disabled.lockAccess();
        accounts.saveAndFlush(disabled);
        UUID investigatorId = subject(investigator), secondId = subject(secondOperator);
        jdbc.update(
                "update auth_accounts set contact_email=? where id=?",
                "investigator@example.test",
                investigatorId);
        jdbc.update(
                "update auth_accounts set contact_email=? where id=?",
                "operator@example.test",
                operatorId);
        jdbc.update(
                "update auth_accounts set contact_email=? where id=?",
                "reviewer@example.test",
                secondId);
        String alert = aiAlert(issue(), "investigation-mail");
        var c = body(caseCreate(List.of(alert)).andExpect(status().isCreated()).andReturn());
        String id = c.path("id").asText();
        UUID caseId = UUID.fromString(id);
        c =
                body(
                        call(
                                        post("/api/v1/cases/" + id + "/assignment"),
                                        operator,
                                        Map.of(
                                                "version",
                                                c.path("version").asLong(),
                                                "investigatorId",
                                                investigatorId,
                                                "note",
                                                "PRIVATE-ASSIGNMENT"))
                                .andExpect(status().isOk())
                                .andReturn());
        assertThat(caseEmailRecipients(caseId, "INVESTIGATOR_ASSIGNED"))
                .containsExactly(investigatorId);
        c =
                body(
                        call(
                                        post("/api/v1/cases/" + id + "/notes"),
                                        investigator,
                                        Map.of(
                                                "version",
                                                c.path("version").asLong(),
                                                "findings",
                                                "PRIVATE-FINDINGS",
                                                "transactionIds",
                                                List.of()))
                                .andExpect(status().isOk())
                                .andReturn());
        assertThat(caseEmailRecipients(caseId, "FINDINGS_SAVED")).containsExactly(investigatorId);
        for (int round = 0; round < 2; round++) {
            long version = c.path("version").asLong();
            var report =
                    Map.of(
                            "version",
                            version,
                            "findings",
                            "PRIVATE-REPORT",
                            "proposedConclusion",
                            "FALSE_ALERT");
            call(post("/api/v1/cases/" + id + "/reports"), investigator, report)
                    .andExpect(status().isOk());
            call(post("/api/v1/cases/" + id + "/reports"), investigator, report)
                    .andExpect(status().isConflict());
            c = caseGet(id);
            if (round == 0) {
                c =
                        body(
                                call(
                                                post("/api/v1/cases/" + id + "/review"),
                                                operator,
                                                Map.of(
                                                        "version",
                                                        c.path("version").asLong(),
                                                        "approved",
                                                        false,
                                                        "note",
                                                        "PRIVATE-REQUEST"))
                                        .andExpect(status().isOk())
                                        .andReturn());
                assertThat(caseEmailRecipients(caseId, "ADDITIONAL_WORK_REQUESTED"))
                        .containsExactly(investigatorId);
            }
        }
        assertThat(caseEmailRecipients(caseId, "REPORT_SUBMITTED"))
                .containsExactlyInAnyOrder(operatorId, secondId, operatorId, secondId);
        call(
                        post("/api/v1/cases/" + id + "/review"),
                        operator,
                        Map.of(
                                "version",
                                c.path("version").asLong(),
                                "approved",
                                true,
                                "conclusion",
                                "FALSE_ALERT",
                                "note",
                                "PRIVATE-CONCLUSION"))
                .andExpect(status().isOk());
        assertThat(caseEmailRecipients(caseId, "CASE_CLOSED")).containsExactly(investigatorId);
        var rows =
                jdbc.queryForList(
                        "select n.id,n.kind,n.recipient_id,d.status from user_notifications n join"
                            + " notification_email_deliveries d on d.id=n.id where"
                            + " n.reference_id=?",
                        caseId);
        assertThat(rows).hasSize(8);
        assertThat(rows.toString()).doesNotContain("PRIVATE-");
        for (var row : rows) {
            UUID notificationId = (UUID) row.get("id");
            emailDelivery.dispatch(notificationId);
            emailDelivery.dispatch(notificationId);
            assertThat(
                            jdbc.queryForObject(
                                    "select status from notification_email_deliveries where id=?",
                                    String.class,
                                    notificationId))
                    .isEqualTo("SUBMITTED");
        }
        verify(businessMail, times(4)).send(eq("investigator@example.test"), anyString(), any());
        verify(businessMail, times(2))
                .send(eq("operator@example.test"), eq("REPORT_SUBMITTED"), any());
        verify(businessMail, times(2))
                .send(eq("reviewer@example.test"), eq("REPORT_SUBMITTED"), any());
        verify(businessMail, times(8)).send(any(), any(), any());

        // Self-investigation has its own notification, and a lock before delivery cancels email.
        var own =
                body(
                        caseCreate(List.of(aiAlert(issue(), "self-mail")))
                                .andExpect(status().isCreated())
                                .andReturn());
        call(
                        post("/api/v1/cases/" + own.path("id").asText() + "/start"),
                        operator,
                        Map.of("version", own.path("version").asLong(), "note", "PRIVATE-SELF"))
                .andExpect(status().isOk());
        UUID ownCase = UUID.fromString(own.path("id").asText());
        assertThat(caseEmailRecipients(ownCase, "SELF_INVESTIGATION_STARTED"))
                .containsExactly(operatorId);
        UUID queued =
                jdbc.queryForObject(
                        "select id from user_notifications where reference_id=? and"
                            + " kind='SELF_INVESTIGATION_STARTED'",
                        UUID.class,
                        ownCase);
        var locked = accounts.findById(operatorId).orElseThrow();
        locked.lockAccess();
        accounts.saveAndFlush(locked);
        clearInvocations(businessMail);
        emailDelivery.dispatch(queued);
        assertThat(
                        jdbc.queryForObject(
                                "select status from notification_email_deliveries where id=?",
                                String.class,
                                queued))
                .isEqualTo("CANCELLED");
        verifyNoInteractions(businessMail);
    }

    private List<UUID> caseEmailRecipients(UUID caseId, String kind) {
        return jdbc.queryForList(
                "select n.recipient_id from user_notifications n join notification_email_deliveries"
                    + " d on n.id=d.id where n.reference_id=? and n.kind=?",
                UUID.class,
                caseId,
                kind);
    }

    @Test
    void platformMonitoringContainsOnlySafeOperationalMetadata() throws Exception {
        active(true);
        submit(issue(), submission("monitor1", "900000", "SECRET")).andExpect(status().isOk());
        String path = "/api/v1/platform/operations";
        var query =
                get(path)
                        .param("from", clockNow.minusSeconds(60).toString())
                        .param("to", clockNow.plusSeconds(60).toString());
        mvc.perform(query.header("Authorization", "Bearer " + operator))
                .andExpect(status().isForbidden());
        var result =
                mvc.perform(
                                get(path)
                                        .param("from", clockNow.minusSeconds(60).toString())
                                        .param("to", clockNow.plusSeconds(60).toString())
                                        .header("Authorization", "Bearer " + admin))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.ai").value("UNKNOWN"))
                        .andReturn();
        assertThat(result.getResponse().getContentAsString())
                .doesNotContain("SECRET", "protectedValues", "contactEmail", "findings");
    }

    private JsonNode merchantConnection(String source) throws Exception {
        return body(call(post(wpath("/woocommerce-connections")),staff,
                Map.of("label","Synthetic shop","sourceUrl",source)).andExpect(status().isCreated()).andReturn());
    }

    private String merchantSignature(String secret, byte[] bytes) throws Exception {
        var mac=javax.crypto.Mac.getInstance("HmacSHA256");
        mac.init(new javax.crypto.spec.SecretKeySpec(secret.getBytes(java.nio.charset.StandardCharsets.UTF_8),"HmacSHA256"));
        return Base64.getEncoder().encodeToString(mac.doFinal(bytes));
    }

    private ResultActions merchantDelivery(String id,String secret,String source,String raw) throws Exception {
        byte[] bytes=raw.getBytes(java.nio.charset.StandardCharsets.UTF_8);
        return mvc.perform(post("/api/v1/ingestion/woocommerce/"+id).contentType("application/json")
                .content(bytes).header("X-WC-Webhook-Signature",merchantSignature(secret,bytes))
                .header("X-WC-Webhook-Source",source).header("X-WC-Webhook-Topic","order.updated"));
    }

    @Test
    void merchantConnectionLifecycleUsesRealHttpDatabaseRulesAndRotation() throws Exception {
        active(false);
        var issued=merchantConnection("https://merchant.example/");
        String id=issued.path("connection").path("id").asText(), secret=issued.path("secret").asText();
        String manage=wpath("/woocommerce-connections/"+id), receive="/api/v1/ingestion/woocommerce/"+id;
        assertThat(issued.path("connection").path("state").asText()).isEqualTo("AWAITING_SETUP");
        assertThat(jdbc.queryForObject("select protected_secret from merchant_connections where id=?",String.class,UUID.fromString(id)))
                .doesNotContain(secret);
        mvc.perform(post(receive).contentType("application/x-www-form-urlencoded").param("webhook_id","5"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PING_ONLY"));
        mvc.perform(get(manage).header("Authorization","Bearer "+sme)).andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("REACHABLE_UNVERIFIED")).andExpect(jsonPath("$.secret").doesNotExist());
        String raw="{\"id\":81,\"status\":\"processing\",\"date_paid_gmt\":\"2026-12-01T00:00:00\",\"total\":\"900000.00\",\"currency\":\"VND\",\"payment_method\":\"cod\"}";
        merchantDelivery(id,secret,"https://merchant.example/",raw).andExpect(status().isOk())
                .andExpect(jsonPath("$.transaction.detection.outcome").value("ABNORMAL"));
        merchantDelivery(id,secret,"https://merchant.example/",raw).andExpect(status().isOk())
                .andExpect(jsonPath("$.transaction.duplicate").value(true));
        merchantDelivery(id,secret,"https://other.example/",raw).andExpect(status().isBadRequest());
        var rotated=body(call(post(manage+"/rotate-secret"),staff,Map.of("version",0)).andExpect(status().isOk()).andReturn());
        String newSecret=rotated.path("secret").asText();
        assertThat(newSecret).isNotEqualTo(secret);
        merchantDelivery(id,secret,"https://merchant.example/",raw).andExpect(status().isUnauthorized());
        merchantDelivery(id,newSecret,"https://merchant.example/",raw).andExpect(status().isOk());
        call(post(manage+"/status"),staff,Map.of("version",0,"enabled",false)).andExpect(status().isConflict());
        call(post(manage+"/status"),staff,Map.of("version",1,"enabled",false)).andExpect(status().isOk());
        merchantDelivery(id,newSecret,"https://merchant.example/",raw).andExpect(status().isNotFound());
        call(post(manage+"/status"),staff,Map.of("version",2,"enabled",true)).andExpect(status().isOk());
        merchantDelivery(id,newSecret,"https://merchant.example/",raw).andExpect(status().isOk());
        mvc.perform(get("/api/v1/transactions").header("Authorization","Bearer "+operator))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    void merchantManagementEnforcesRolesAndAssignmentAndDoesNotLeakSecrets() throws Exception {
        var issued=merchantConnection("https://merchant.example/");
        String id=issued.path("connection").path("id").asText(), secret=issued.path("secret").asText();
        String manage=wpath("/woocommerce-connections");
        for(String token:List.of(admin,sme,operator,investigator))
            call(post(manage),token,Map.of("label","Other","sourceUrl","https://other.example/"))
                    .andExpect(status().isForbidden());
        call(post(manage),token(Role.IMPLEMENTATION_STAFF,null),Map.of("label","Other","sourceUrl","https://other.example/"))
                .andExpect(status().isNotFound());
        mvc.perform(get(manage).header("Authorization","Bearer "+sme)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control","no-store"))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString(secret))));
        mvc.perform(get(manage+"/"+id).header("Authorization","Bearer "+other)).andExpect(status().isForbidden());
        call(post(manage),staff,Map.of("label","Duplicate","sourceUrl","https://merchant.example"))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/v1/ingestion/woocommerce/"+id).contentType("application/x-www-form-urlencoded")
                .param("webhook_id","5","6")).andExpect(status().isBadRequest());
        var assigned=assignments.findByWorkspaceIdAndStaffId(workspace.getId(),staffId).orElseThrow();
        assigned.remove(); assignments.saveAndFlush(assigned);
        call(post(manage+"/"+id+"/rotate-secret"),staff,Map.of("version",0)).andExpect(status().isNotFound());
    }

    @Test
    void signedUnpaidEventsVerifyTransportWithoutInventingPaymentsOrBypassingActivation() throws Exception {
        var issued=merchantConnection("https://merchant.example/");
        String id=issued.path("connection").path("id").asText(),secret=issued.path("secret").asText();
        String unpaid="{\"id\":81,\"status\":\"processing\",\"date_paid_gmt\":null}";
        merchantDelivery(id,secret,"https://merchant.example/",unpaid).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IGNORED_NOT_PAID"));
        mvc.perform(get(wpath("/woocommerce-connections/"+id)).header("Authorization","Bearer "+staff))
                .andExpect(status().isOk()).andExpect(jsonPath("$.state").value("VERIFIED"));
        String paid="{\"id\":81,\"status\":\"completed\",\"date_paid_gmt\":\"2026-12-01T00:00:00\",\"total\":\"900000\",\"currency\":\"VND\",\"payment_method\":\"cod\"}";
        merchantDelivery(id,secret,"https://merchant.example/",paid).andExpect(status().isConflict());
        assertThat(jdbc.queryForObject("select count(*) from ingested_transactions where workspace_id=?",Long.class,workspace.getId())).isZero();
    }

    @Test
    void merchantSignaturesCannotCrossEnterprisesAndConcurrentRetriesRemainUnique() throws Exception {
        active(false);
        var first=merchantConnection("https://merchant.example/");
        UUID secondWorkspace=accounts.findById(subject(other)).orElseThrow().getWorkspaceId();
        assignments.saveAndFlush(new StaffAssignment(secondWorkspace,staffId));
        var second=body(call(post("/api/v1/workspaces/"+secondWorkspace+"/woocommerce-connections"),staff,
                Map.of("label","Second shop","sourceUrl","https://merchant.example/"))
                .andExpect(status().isCreated()).andReturn());
        String firstId=first.path("connection").path("id").asText(),secret=first.path("secret").asText();
        String unpaid="{\"id\":81,\"status\":\"processing\",\"date_paid_gmt\":null}";
        merchantDelivery(firstId,second.path("secret").asText(),"https://merchant.example/",unpaid)
                .andExpect(status().isUnauthorized());
        String secondAdmin=token(Role.SME_ADMIN,workspaces.findById(secondWorkspace).orElseThrow());
        mvc.perform(get("/api/v1/workspaces/"+secondWorkspace+"/woocommerce-connections/"+firstId)
                .header("Authorization","Bearer "+secondAdmin)).andExpect(status().isNotFound());
        String paid="{\"id\":81,\"status\":\"completed\",\"date_paid_gmt\":\"2026-12-01T00:00:00\",\"total\":\"900000\",\"currency\":\"VND\",\"payment_method\":\"cod\"}";
        try(var pool=Executors.newFixedThreadPool(2)) {
            var one=pool.submit(()->body(merchantDelivery(firstId,secret,"https://merchant.example/",paid)
                    .andExpect(status().isOk()).andReturn()));
            var two=pool.submit(()->body(merchantDelivery(firstId,secret,"https://merchant.example/",paid)
                    .andExpect(status().isOk()).andReturn()));
            assertThat(List.of(one.get(30,TimeUnit.SECONDS).path("status").asText(),two.get(30,TimeUnit.SECONDS).path("status").asText()))
                    .containsExactlyInAnyOrder("PROCESSED","DUPLICATE");
        }
        assertThat(jdbc.queryForObject("select count(*) from ingested_transactions where workspace_id=?",Long.class,workspace.getId())).isEqualTo(1L);
        assertThat(jdbc.queryForObject("select count(*) from ingested_transactions where workspace_id=?",Long.class,secondWorkspace)).isZero();
    }

    @Test
    void activatedJsonSubmissionRunsSharedRulesAndDeduplicatesConcurrentRetries() throws Exception {
        active(false);
        String key = issue();
        String payload = submission("payment-1", "800000.00", "SYNTHETIC-PRIVATE");
        var start = new CountDownLatch(1);
        List<MvcResult> results;
        try (var pool = Executors.newFixedThreadPool(2)) {
            Callable<MvcResult> run =
                    () -> {
                        start.await();
                        return submit(key, payload).andReturn();
                    };
            var a = pool.submit(run);
            var b = pool.submit(run);
            start.countDown();
            results = List.of(a.get(20, TimeUnit.SECONDS), b.get(20, TimeUnit.SECONDS));
        }
        assertThat(results).allMatch(r -> r.getResponse().getStatus() == 200);
        var first = body(results.getFirst());
        assertThat(
                        results.stream()
                                .map(
                                        r -> {
                                            try {
                                                return body(r).path("status").asText();
                                            } catch (Exception e) {
                                                throw new RuntimeException(e);
                                            }
                                        }))
                .containsExactlyInAnyOrder("PROCESSED", "DUPLICATE");
        assertThat(first.path("detection").path("outcome").asText()).isEqualTo("ABNORMAL");
        submit(key, submission("payment-1", "800000", "SYNTHETIC-PRIVATE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.duplicate").value(true));
        submit(key, submission("payment-1", "900000", "SYNTHETIC-PRIVATE"))
                .andExpect(status().isConflict());
        var view =
                mvc.perform(
                                get("/api/v1/transactions/" + first.path("id").asText())
                                        .header("Authorization", "Bearer " + operator))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.values.contact").value("[REDACTED]"))
                        .andReturn();
        assertThat(view.getResponse().getContentAsString()).doesNotContain("SYNTHETIC-PRIVATE");
        mvc.perform(get("/api/v1/alerts").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    void numericJsonPreservesExactMoneyAndRequiresTimestampText() throws Exception {
        active(false);
        String key = issue();
        String amount = "9007199254740993.00000001";
        String numeric =
                submission("precise", amount, "secret").replace("\"" + amount + "\"", amount);
        String id =
                body(submit(key, numeric).andExpect(status().isOk()).andReturn())
                        .path("id")
                        .asText();
        submit(key, submission("precise", amount, "secret"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.duplicate").value(true));
        var view =
                mvc.perform(
                                get("/api/v1/transactions/" + id)
                                        .header("Authorization", "Bearer " + operator))
                        .andExpect(status().isOk())
                        .andReturn();
        assertThat(view.getResponse().getContentAsString()).contains(amount);
        submit(
                        key,
                        submission("invalid-time", "1", "secret")
                                .replace("\"" + transactionTime + "\"", "123"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void invalidKeysRevocationActivationAndTenantRolesProtectProduction() throws Exception {
        String key = issue();
        submit(key, submission("p1", "100", "secret")).andExpect(status().isConflict());
        submit("invalid", "{malformed").andExpect(status().isUnauthorized());
        active(false);
        String id =
                body(submit(key, submission("p1", "100", "secret"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("id")
                        .asText();
        for (String token : List.of(admin, staff, sme, investigator))
            mvc.perform(
                            get("/api/v1/transactions/" + id)
                                    .header("Authorization", "Bearer " + token))
                    .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/transactions/" + id).header("Authorization", "Bearer " + other))
                .andExpect(status().isNotFound());
        var keys =
                body(
                        mvc.perform(
                                        get(wpath("/ingestion-keys"))
                                                .header("Authorization", "Bearer " + sme))
                                .andExpect(status().isOk())
                                .andReturn());
        assertThat(keys.toString()).doesNotContain(key, "keyHash");
        call(
                        post(
                                wpath(
                                        "/ingestion-keys/"
                                                + keys.get(0).path("id").asText()
                                                + "/revoke")),
                        staff,
                        Map.of())
                .andExpect(status().isNoContent());
        submit(key, submission("p2", "100", "secret")).andExpect(status().isUnauthorized());
    }

    @Test
    void explicitFieldGrantIsRequiredAndRevocationAppliesImmediately() throws Exception {
        active(false);
        String key = issue();
        String id =
                body(submit(key, submission("p1", "100", "SYNTHETIC-PRIVATE"))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("id")
                        .asText();
        call(
                        post("/api/v1/transactions/" + id + "/reveal"),
                        operator,
                        Map.of("fields", List.of("contact")))
                .andExpect(status().isForbidden());
        String permissionPath = wpath("/personnel/" + operatorId + "/field-permissions");
        call(
                        put(permissionPath),
                        sme,
                        Map.of(
                                "version",
                                accounts.findById(operatorId).orElseThrow().getVersion(),
                                "fields",
                                List.of("contact")))
                .andExpect(status().isOk());
        operator = login(accounts.findById(operatorId).orElseThrow(), workspace);
        call(
                        post("/api/v1/transactions/" + id + "/reveal"),
                        operator,
                        Map.of("fields", List.of("contact")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.contact").value("SYNTHETIC-PRIVATE"));
        call(
                        put(permissionPath),
                        sme,
                        Map.of(
                                "version",
                                accounts.findById(operatorId).orElseThrow().getVersion(),
                                "fields",
                                List.of()))
                .andExpect(status().isOk());
        operator = login(accounts.findById(operatorId).orElseThrow(), workspace);
        call(
                        post("/api/v1/transactions/" + id + "/reveal"),
                        operator,
                        Map.of("fields", List.of("contact")))
                .andExpect(status().isForbidden());
    }

    @Test
    void subscriptionFallsBackAndRecoveryKeepsHistoryWithoutDuplicatingAiAlerts() throws Exception {
        active(true);
        String key = issue();
        var accepted =
                body(
                        submit(key, submission("p1", "900000", "secret"))
                                .andExpect(status().isOk())
                                .andReturn());
        String id = accepted.path("id").asText();
        assertThat(accepted.path("detection").path("source").asText()).isEqualTo("RULE_FALLBACK");
        call(post("/api/v1/transactions/" + id + "/recover-ai"), operator, Map.of())
                .andExpect(status().isServiceUnavailable());
        when(ai.classify(any()))
                .thenReturn(Optional.of(new AiClassifier.Result(true, "synthetic-model-v1")));
        for (int i = 0; i < 2; i++)
            call(post("/api/v1/transactions/" + id + "/recover-ai"), operator, Map.of())
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.detection.source").value("AI"));
        mvc.perform(get("/api/v1/transactions/" + id).header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attempts.length()").value(2));
        mvc.perform(get("/api/v1/alerts").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void malformedAndOversizedBodiesFailBeforeAnyAcceptance() throws Exception {
        active(false);
        String key = issue();
        submit(key, "{\"transactionId\":\"p1\",\"transactionId\":\"p2\"}")
                .andExpect(status().isBadRequest());
        submit(key, submission("p1", "invalid", "secret")).andExpect(status().isBadRequest());
        submit(key, "x".repeat(262145)).andExpect(status().isPayloadTooLarge());
        mvc.perform(get("/api/v1/transactions").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void casesRequireEligibleUniqueAiAlertsAndInvestigatorsOnlySeeAssignments() throws Exception {
        active(true);
        String key = issue();
        submit(key, submission("fallback", "900000", "secret")).andExpect(status().isOk());
        var ruleAlert =
                body(mvc.perform(
                                        get("/api/v1/alerts")
                                                .header("Authorization", "Bearer " + operator))
                                .andReturn())
                        .path("items")
                        .get(0);
        caseCreate(List.of(ruleAlert.path("id").asText())).andExpect(status().isBadRequest());
        String alert = aiAlert(key, "ai1");
        var c = body(caseCreate(List.of(alert)).andExpect(status().isCreated()).andReturn());
        String id = c.path("id").asText();
        assertThat(c.path("status").asText()).isEqualTo("OPEN");
        caseCreate(List.of(alert)).andExpect(status().isConflict());
        mvc.perform(get("/api/v1/cases/" + id).header("Authorization", "Bearer " + investigator))
                .andExpect(status().isNotFound());
        var assigned =
                body(
                        call(
                                        post("/api/v1/cases/" + id + "/assignment"),
                                        operator,
                                        Map.of(
                                                "version",
                                                c.path("version").asLong(),
                                                "investigatorId",
                                                subject(investigator),
                                                "note",
                                                "Assigned synthetic case"))
                                .andExpect(status().isOk())
                                .andReturn());
        assertThat(assigned.path("status").asText()).isEqualTo("INVESTIGATING");
        mvc.perform(get("/api/v1/cases/" + id).header("Authorization", "Bearer " + investigator))
                .andExpect(status().isOk());
        String unassigned = token(Role.INVESTIGATOR, workspace);
        mvc.perform(get("/api/v1/cases/" + id).header("Authorization", "Bearer " + unassigned))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/cases/" + id).header("Authorization", "Bearer " + admin))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/cases/" + id).header("Authorization", "Bearer " + other))
                .andExpect(status().isNotFound());
        call(
                        post("/api/v1/cases/" + id + "/reports"),
                        operator,
                        Map.of(
                                "version",
                                assigned.path("version").asLong(),
                                "findings",
                                "Not assigned",
                                "proposedConclusion",
                                "FALSE_ALERT"))
                .andExpect(status().isConflict());
    }

    @Test
    void caseLookupsConnectAssignmentToTransactionWithoutOpeningDirectories() throws Exception {
        active(true);
        String alert = aiAlert(issue(), "lookup");
        var c = body(caseCreate(List.of(alert)).andExpect(status().isCreated()).andReturn());
        String path = "/api/v1/cases/" + c.path("id").asText();
        var person = accounts.findById(subject(investigator)).orElseThrow();
        person.changeDisplayName("Synthetic Investigator");
        accounts.saveAndFlush(person);
        mvc.perform(get(path + "/investigators").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(person.getId().toString()))
                .andExpect(jsonPath("$[0].displayName").value("Synthetic Investigator"))
                .andExpect(jsonPath("$[0].contactEmail").doesNotExist())
                .andExpect(jsonPath("$[0].loginName").doesNotExist());
        mvc.perform(get(path + "/investigators").header("Authorization", "Bearer " + other))
                .andExpect(status().isNotFound());
        mvc.perform(get(path + "/investigators").header("Authorization", "Bearer " + investigator))
                .andExpect(status().isForbidden());
        mvc.perform(get(path + "/alerts").header("Authorization", "Bearer " + investigator))
                .andExpect(status().isNotFound());
        call(post(path + "/assignment"), operator, Map.of("version", c.path("version").asLong(),
                "investigatorId", person.getId(), "note", "Synthetic assignment"))
                .andExpect(status().isOk());
        var alertBody = body(mvc.perform(get(path + "/alerts")
                        .header("Authorization", "Bearer " + investigator))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(alert)).andReturn());
        mvc.perform(get(path + "/transactions/" + alertBody.get(0).path("transactionId").asText())
                        .header("Authorization", "Bearer " + investigator))
                .andExpect(status().isOk());
        mvc.perform(get(path + "/alerts").header("Authorization", "Bearer " + other))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/alerts/" + alert).header("Authorization", "Bearer " + investigator))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/members").header("Authorization", "Bearer " + operator))
                .andExpect(status().isForbidden());
        mvc.perform(get(path + "/alerts")).andExpect(status().isUnauthorized());
    }

    @Test
    void reportsAreVersionedReviewReturnsForWorkAndOnlyOperatorCloses() throws Exception {
        active(true);
        String key = issue();
        String alert = aiAlert(key, "ai1");
        var c = body(caseCreate(List.of(alert)).andExpect(status().isCreated()).andReturn());
        String id = c.path("id").asText();
        c =
                body(
                        call(
                                        post("/api/v1/cases/" + id + "/assignment"),
                                        operator,
                                        Map.of(
                                                "version",
                                                c.path("version").asLong(),
                                                "investigatorId",
                                                subject(investigator),
                                                "note",
                                                "Assign"))
                                .andExpect(status().isOk())
                                .andReturn());
        call(
                        post("/api/v1/cases/" + id + "/reports"),
                        investigator,
                        Map.of(
                                "version",
                                c.path("version").asLong(),
                                "findings",
                                "Synthetic report one",
                                "proposedConclusion",
                                "INSUFFICIENT_EVIDENCE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.number").value(1));
        c = caseGet(id);
        call(
                        post("/api/v1/cases/" + id + "/review"),
                        investigator,
                        Map.of(
                                "version",
                                c.path("version").asLong(),
                                "approved",
                                true,
                                "conclusion",
                                "FALSE_ALERT",
                                "note",
                                "Invalid reviewer"))
                .andExpect(status().isForbidden());
        c =
                body(
                        call(
                                        post("/api/v1/cases/" + id + "/review"),
                                        operator,
                                        Map.of(
                                                "version",
                                                c.path("version").asLong(),
                                                "approved",
                                                false,
                                                "note",
                                                "Need more evidence"))
                                .andExpect(status().isOk())
                                .andReturn());
        call(
                        post("/api/v1/cases/" + id + "/reports"),
                        investigator,
                        Map.of(
                                "version",
                                c.path("version").asLong(),
                                "findings",
                                "Synthetic report two",
                                "proposedConclusion",
                                "ABNORMAL_LEGITIMATE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.number").value(2));
        c = caseGet(id);
        call(
                        post("/api/v1/cases/" + id + "/review"),
                        operator,
                        Map.of(
                                "version",
                                c.path("version").asLong(),
                                "approved",
                                true,
                                "conclusion",
                                "ABNORMAL_LEGITIMATE",
                                "note",
                                "Confirmed after review"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CLOSED"));
        mvc.perform(
                        get("/api/v1/cases/" + id + "/reports")
                                .header("Authorization", "Bearer " + sme))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));
        mvc.perform(
                        get("/api/v1/cases/" + id + "/history")
                                .header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(6));
        c = caseGet(id);
        call(
                        post("/api/v1/cases/" + id + "/start"),
                        operator,
                        Map.of("version", c.path("version").asLong(), "note", "No reopen policy"))
                .andExpect(status().isConflict());
    }

    @Test
    void expiryBlocksNewCasesButExistingInvestigationCanFinish() throws Exception {
        active(true);
        String key = issue();
        String first = aiAlert(key, "ai1"), second = aiAlert(key, "ai2");
        var c = body(caseCreate(List.of(first)).andExpect(status().isCreated()).andReturn());
        String id = c.path("id").asText();
        c =
                body(
                        call(
                                        post("/api/v1/cases/" + id + "/start"),
                                        operator,
                                        Map.of(
                                                "version",
                                                c.path("version").asLong(),
                                                "note",
                                                "Operator investigates"))
                                .andExpect(status().isOk())
                                .andReturn());
        clockNow = clockNow.plus(Duration.ofDays(40));
        caseCreate(List.of(second)).andExpect(status().isForbidden());
        call(
                        post("/api/v1/cases/" + id + "/reports"),
                        operator,
                        Map.of(
                                "version",
                                c.path("version").asLong(),
                                "findings",
                                "Completed existing work after expiry",
                                "proposedConclusion",
                                "FALSE_ALERT"))
                .andExpect(status().isOk());
        c = caseGet(id);
        call(
                        post("/api/v1/cases/" + id + "/review"),
                        operator,
                        Map.of(
                                "version",
                                c.path("version").asLong(),
                                "approved",
                                true,
                                "conclusion",
                                "FALSE_ALERT",
                                "note",
                                "Closed existing work"))
                .andExpect(status().isOk());
    }

    @Test
    void caseTransactionDisclosureRequiresAssignmentAndFieldGrantTogether() throws Exception {
        active(true);
        String key = issue();
        String alert = aiAlert(key, "ai1");
        var c = body(caseCreate(List.of(alert)).andExpect(status().isCreated()).andReturn());
        String id = c.path("id").asText();
        String tx =
                body(mvc.perform(
                                        get("/api/v1/alerts/" + alert)
                                                .header("Authorization", "Bearer " + operator))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("transactionId")
                        .asText();
        call(
                        post("/api/v1/cases/" + id + "/assignment"),
                        operator,
                        Map.of(
                                "version",
                                c.path("version").asLong(),
                                "investigatorId",
                                subject(investigator),
                                "note",
                                "Assign"))
                .andExpect(status().isOk());
        String path = "/api/v1/cases/" + id + "/transactions/" + tx;
        mvc.perform(get(path).header("Authorization", "Bearer " + investigator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.values.contact").value("[REDACTED]"));
        call(post(path + "/reveal"), investigator, Map.of("fields", List.of("contact")))
                .andExpect(status().isForbidden());
        UUID inv = subject(investigator);
        call(
                        put(wpath("/personnel/" + inv + "/field-permissions")),
                        sme,
                        Map.of(
                                "version",
                                accounts.findById(inv).orElseThrow().getVersion(),
                                "fields",
                                List.of("contact")))
                .andExpect(status().isOk());
        investigator = login(accounts.findById(inv).orElseThrow(), workspace);
        call(post(path + "/reveal"), investigator, Map.of("fields", List.of("contact")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.contact").value("SYNTHETIC-CASE-PRIVATE"));
        call(
                        patch(wpath("/personnel/" + inv)),
                        sme,
                        Map.of(
                                "version",
                                accounts.findById(inv).orElseThrow().getVersion(),
                                "role",
                                "OPERATOR",
                                "lock",
                                false,
                                "confirmationReference",
                                "Role change requested"))
                .andExpect(status().isConflict());
        call(
                        patch(wpath("/personnel/" + inv)),
                        sme,
                        Map.of(
                                "version",
                                accounts.findById(inv).orElseThrow().getVersion(),
                                "lock",
                                true,
                                "confirmationReference",
                                "Lock immediately"))
                .andExpect(status().isOk());
        mvc.perform(get(path).header("Authorization", "Bearer " + investigator))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void csvImportSharesIdentityWithApiAndRetainsOnlyCountsAndSafeRowOutcomes() throws Exception {
        active(false);
        String key = issue();
        submit(key, submission("p1", "100", "secret")).andExpect(status().isOk());
        String csv =
                "Id,Time,Total,Contact\np1,"
                        + transactionTime
                        + ",100.00,secret\np2,"
                        + transactionTime
                        + ",900000,SYNTHETIC-PRIVATE\np3,"
                        + transactionTime
                        + ",invalid,private-invalid\np1,"
                        + transactionTime
                        + ",999,private-conflict\np4,bad-time,100,private-time\n";
        var batch =
                body(
                        call(
                                        post("/api/v1/imports/csv"),
                                        operator,
                                        Map.of("csv", csv, "idColumn", "Id", "timeColumn", "Time"))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.status").value("COMPLETED"))
                                .andExpect(jsonPath("$.accepted").value(1))
                                .andExpect(jsonPath("$.duplicates").value(1))
                                .andExpect(jsonPath("$.errors").value(3))
                                .andReturn());
        assertThat(batch.toString())
                .doesNotContain(
                        "SYNTHETIC-PRIVATE", "private-invalid", "private-conflict", "private-time");
        mvc.perform(
                        get("/api/v1/imports/" + batch.path("id").asText())
                                .header("Authorization", "Bearer " + other))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/transactions").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));
        call(
                        post("/api/v1/imports/csv"),
                        operator,
                        Map.of("csv", csv, "idColumn", "Id", "timeColumn", "Time"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accepted").value(0))
                .andExpect(jsonPath("$.duplicates").value(2));
        call(
                        post("/api/v1/imports/csv"),
                        operator,
                        Map.of(
                                "csv",
                                "Id,Time\np1," + transactionTime + "\n",
                                "idColumn",
                                "Id",
                                "timeColumn",
                                "Time"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void excelFormatsUseTheSameMappingAndRejectFormulasWithoutExecutingThem() throws Exception {
        active(false);
        for (boolean xlsx : new boolean[] {false, true}) {
            var bytes = workbook(xlsx, false);
            var file =
                    new MockMultipartFile(
                            "file",
                            xlsx ? "test.xlsx" : "test.xls",
                            "application/octet-stream",
                            bytes);
            mvc.perform(
                            multipart("/api/v1/imports/excel")
                                    .file(file)
                                    .param("idColumn", "Id")
                                    .param("timeColumn", "Time")
                                    .header("Authorization", "Bearer " + operator))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.accepted").value(1));
        }
        var formula =
                new MockMultipartFile(
                        "file", "formula.xlsx", "application/octet-stream", workbook(true, true));
        mvc.perform(
                        multipart("/api/v1/imports/excel")
                                .file(formula)
                                .param("idColumn", "Id")
                                .param("timeColumn", "Time")
                                .header("Authorization", "Bearer " + operator))
                .andExpect(status().isBadRequest());
    }

    @Test
    void notificationsAuditAndOverviewAreScopedAndContainNoProductionPlaintext() throws Exception {
        active(false);
        String key = issue();
        submit(key, submission("p1", "900000", "SYNTHETIC-PRIVATE")).andExpect(status().isOk());
        var notifications =
                body(
                        mvc.perform(
                                        get("/api/v1/notifications")
                                                .header("Authorization", "Bearer " + operator))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.totalElements").value(1))
                                .andReturn());
        assertThat(notifications.toString()).doesNotContain("SYNTHETIC-PRIVATE");
        String id = notifications.path("items").get(0).path("id").asText();
        call(post("/api/v1/notifications/" + id + "/read"), other, Map.of())
                .andExpect(status().isNotFound());
        var read =
                body(
                        call(post("/api/v1/notifications/" + id + "/read"), operator, Map.of())
                                .andExpect(status().isOk())
                                .andReturn());
        clockNow = clockNow.plusSeconds(10);
        call(post("/api/v1/notifications/" + id + "/read"), operator, Map.of())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.readAt").value(read.path("readAt").asText()));
        var audit =
                body(
                        mvc.perform(
                                        get("/api/v1/audit-events")
                                                .header("Authorization", "Bearer " + sme))
                                .andExpect(status().isOk())
                                .andReturn());
        assertThat(audit.path("totalElements").asInt()).isGreaterThanOrEqualTo(3);
        assertThat(audit.toString()).doesNotContain("SYNTHETIC-PRIVATE", key);
        mvc.perform(get("/api/v1/audit-events").header("Authorization", "Bearer " + admin))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/v1/reporting/overview").header("Authorization", "Bearer " + sme))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.transactions").value(1))
                .andExpect(jsonPath("$.detection.alerts").value(1));
        mvc.perform(
                        get("/api/v1/reporting/overview")
                                .header("Authorization", "Bearer " + investigator))
                .andExpect(status().isForbidden());
    }

    @Test
    void reportExportChecksCaseScopeAndEscapesSpreadsheetFormulas() throws Exception {
        active(true);
        String key = issue();
        String alert = aiAlert(key, "ai1");
        var c = body(caseCreate(List.of(alert)).andExpect(status().isCreated()).andReturn());
        String id = c.path("id").asText();
        c =
                body(
                        call(
                                        post("/api/v1/cases/" + id + "/start"),
                                        operator,
                                        Map.of(
                                                "version",
                                                c.path("version").asLong(),
                                                "note",
                                                "Start"))
                                .andExpect(status().isOk())
                                .andReturn());
        call(
                        post("/api/v1/cases/" + id + "/reports"),
                        operator,
                        Map.of(
                                "version",
                                c.path("version").asLong(),
                                "findings",
                                "=HYPERLINK(\"https://example.test\")",
                                "proposedConclusion",
                                "FALSE_ALERT"))
                .andExpect(status().isOk());
        var exported =
                mvc.perform(
                                get("/api/v1/reporting/cases/" + id + "/export.csv")
                                        .header("Authorization", "Bearer " + sme))
                        .andExpect(status().isOk())
                        .andReturn();
        assertThat(
                        exported.getResponse()
                                .getContentAsString(java.nio.charset.StandardCharsets.UTF_8))
                .contains("'=");
        mvc.perform(
                        get("/api/v1/reporting/cases/" + id + "/export.csv")
                                .header("Authorization", "Bearer " + other))
                .andExpect(status().isNotFound());
    }

    @Test
    void reportFileIsSubmittedAtomicallyAndDownloadRequiresCurrentCaseAccess() throws Exception {
        active(true);
        String alert = aiAlert(issue(), "report-file");
        var c = body(caseCreate(List.of(alert)).andExpect(status().isCreated()).andReturn());
        String path = "/api/v1/cases/" + c.path("id").asText();
        c = body(call(post(path + "/assignment"), operator, Map.of("version", c.path("version").asLong(),
                "investigatorId", subject(investigator), "note", "Synthetic assignment"))
                .andExpect(status().isOk()).andReturn());
        var reportPart = new MockMultipartFile("report", "", "application/json",
                json.writeValueAsBytes(Map.of("version", c.path("version").asLong(),
                        "findings", "Synthetic findings", "proposedConclusion", "FALSE_ALERT")));
        var filePart = new MockMultipartFile("file", "evidence.txt", "text/plain",
                "SYNTHETIC-REPORT-PRIVATE".getBytes(java.nio.charset.StandardCharsets.UTF_8));
        var report = body(mvc.perform(multipart(path + "/reports").file(reportPart).file(filePart)
                        .header("Authorization", "Bearer " + investigator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.attachment.fileName").value("evidence.txt"))
                .andExpect(jsonPath("$.attachment.storage").doesNotExist()).andReturn());
        String download = path + "/reports/" + report.path("id").asText() + "/attachment/content";
        mvc.perform(get(download).header("Authorization", "Bearer " + investigator))
                .andExpect(status().isOk()).andExpect(content().string("SYNTHETIC-REPORT-PRIVATE"))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));
        mvc.perform(get(download).header("Authorization", "Bearer " + sme)).andExpect(status().isOk());
        mvc.perform(get(download).header("Authorization", "Bearer " + other)).andExpect(status().isNotFound());
        mvc.perform(get(download).header("Authorization", "Bearer " + token(Role.INVESTIGATOR, workspace)))
                .andExpect(status().isNotFound());
        mvc.perform(get(download.replace(report.path("id").asText(), UUID.randomUUID().toString()))
                        .header("Authorization", "Bearer " + operator)).andExpect(status().isNotFound());
        mvc.perform(multipart(path + "/reports").file(reportPart).file(filePart)
                        .header("Authorization", "Bearer " + investigator)).andExpect(status().isConflict());
    }

    @Test
    void onboardingDocumentsAreEncryptedAndOnlyOnboardingRolesMayReadThem() throws Exception {
        var file =
                new MockMultipartFile(
                        "file",
                        "policy.txt",
                        "text/plain",
                        "SYNTHETIC-ONBOARDING-PRIVATE"
                                .getBytes(java.nio.charset.StandardCharsets.UTF_8));
        var created =
                body(
                        mvc.perform(
                                        multipart(wpath("/documents"))
                                                .file(file)
                                                .header("Authorization", "Bearer " + sme))
                                .andExpect(status().isCreated())
                                .andReturn());
        UUID id = UUID.fromString(created.path("id").asText());
        assertThat(documents.findById(id).orElseThrow().getProtectedDocument())
                .doesNotContain("SYNTHETIC-ONBOARDING-PRIVATE", "policy.txt");
        mvc.perform(
                        get(wpath("/documents/" + id + "/content"))
                                .header("Authorization", "Bearer " + staff))
                .andExpect(status().isOk())
                .andExpect(content().string("SYNTHETIC-ONBOARDING-PRIVATE"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));
        mvc.perform(
                        get(wpath("/documents/" + id + "/content"))
                                .header("Authorization", "Bearer " + operator))
                .andExpect(status().isForbidden());
        var unsafe = new MockMultipartFile("file", "../policy.txt", "text/plain", new byte[] {1});
        mvc.perform(
                        multipart(wpath("/documents"))
                                .file(unsafe)
                                .header("Authorization", "Bearer " + sme))
                .andExpect(status().isBadRequest());
    }

    @Test
    void ruleLibraryCrudNeverMutatesAcceptedReleaseAndRejectsStaleOrForeignFields()
            throws Exception {
        active(false);
        var rule =
                (com.fasterxml.jackson.databind.node.ObjectNode)
                        json.readTree(definition).path("rules").get(0);
        rule.put("id", "library-large");
        String root = wpath("/rules");
        call(post(root), sme, Map.of("rule", rule)).andExpect(status().isForbidden());
        var created =
                body(
                        call(post(root), staff, Map.of("rule", rule))
                                .andExpect(status().isCreated())
                                .andReturn());
        String path = root + "/" + created.path("id").asText();
        rule.put("description", "Updated library explanation");
        var updated =
                body(
                        call(
                                        put(path),
                                        staff,
                                        Map.of(
                                                "version",
                                                created.path("version").asLong(),
                                                "rule",
                                                rule))
                                .andExpect(status().isOk())
                                .andReturn());
        rule.put("enabled", false);
        call(put(path), staff, Map.of("version", created.path("version").asLong(), "rule", rule))
                .andExpect(status().isConflict());
        updated =
                body(
                        call(
                                        put(path),
                                        staff,
                                        Map.of(
                                                "version",
                                                updated.path("version").asLong(),
                                                "rule",
                                                rule))
                                .andExpect(status().isOk())
                                .andReturn());
        mvc.perform(
                        delete(path)
                                .param("version", updated.path("version").asText())
                                .header("Authorization", "Bearer " + staff))
                .andExpect(status().isNoContent());
        mvc.perform(get(path).header("Authorization", "Bearer " + sme))
                .andExpect(status().isNotFound());
        submit(issue(), submission("p1", "900000", "secret"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.detection.outcome").value("ABNORMAL"));
        rule.put("id", "invalid-field");
        ((com.fasterxml.jackson.databind.node.ObjectNode) rule.path("conditions").get(0))
                .put("field", "undeclared");
        call(post(root), staff, Map.of("rule", rule)).andExpect(status().isBadRequest());
    }

    private byte[] workbook(boolean xlsx, boolean formula) throws Exception {
        try (Workbook wb = xlsx ? new XSSFWorkbook() : new HSSFWorkbook();
                var out = new ByteArrayOutputStream()) {
            var sheet = wb.createSheet("Transactions");
            var header = sheet.createRow(0);
            String[] columns = {"Id", "Time", "Total", "Contact"};
            for (int i = 0; i < columns.length; i++) header.createCell(i).setCellValue(columns[i]);
            var row = sheet.createRow(1);
            row.createCell(0).setCellValue("excel-" + (xlsx ? "xlsx" : "xls"));
            row.createCell(1).setCellValue(transactionTime);
            if (formula) row.createCell(2).setCellFormula("1+1");
            else row.createCell(2).setCellValue(100);
            row.createCell(3).setCellValue("SYNTHETIC-EXCEL-PRIVATE");
            wb.write(out);
            return out.toByteArray();
        }
    }

    @Test
    void matchingMultipleRulesStillCreatesOneRuleAlertAndRedactsSensitiveOperands()
            throws Exception {
        var config = (com.fasterxml.jackson.databind.node.ObjectNode) json.readTree(definition);
        var rules = (com.fasterxml.jackson.databind.node.ArrayNode) config.path("rules");
        var additional = (com.fasterxml.jackson.databind.node.ObjectNode) rules.get(0).deepCopy();
        additional.put("id", "contact-review");
        additional.put("name", "Contact review");
        additional.put("logic", "OR");
        ((com.fasterxml.jackson.databind.node.ArrayNode) additional.path("conditions"))
                .add(
                        json.valueToTree(
                                Map.of(
                                        "field",
                                        "contact",
                                        "operator",
                                        "EQ",
                                        "value",
                                        "SYNTHETIC-PRIVATE")));
        rules.add(additional);
        definition = json.writeValueAsString(config);
        active(false);
        submit(issue(), submission("multiple", "900000", "SYNTHETIC-PRIVATE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.detection.rules.length()").value(2));
        var response =
                mvc.perform(get("/api/v1/alerts").header("Authorization", "Bearer " + operator))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.totalElements").value(1))
                        .andExpect(
                                jsonPath("$.items[0].rules[0].conditions[0].expected")
                                        .value(800000))
                        .andExpect(
                                jsonPath("$.items[0].rules[1].conditions[1].expected")
                                        .value("[REDACTED]"))
                        .andReturn();
        assertThat(response.getResponse().getContentAsString()).doesNotContain("SYNTHETIC-PRIVATE");
    }

    @Test
    void importSystemFailurePreservesCommittedRowsAndReportsFailedBatch() throws Exception {
        active(false);
        var calls = new java.util.concurrent.atomic.AtomicInteger();
        doAnswer(
                        invocation -> {
                            if (calls.incrementAndGet() == 2)
                                throw new org.springframework.web.server.ResponseStatusException(
                                        org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                                        "Synthetic storage outage");
                            return invocation.callRealMethod();
                        })
                .when(protector)
                .encrypt(any(), any());
        String csv =
                "Id,Time,Total,Contact\np1,"
                        + transactionTime
                        + ",100,first\np2,"
                        + transactionTime
                        + ",100,second\n";
        call(
                        post("/api/v1/imports/csv"),
                        operator,
                        Map.of("csv", csv, "idColumn", "Id", "timeColumn", "Time"))
                .andExpect(status().isServiceUnavailable());
        mvc.perform(get("/api/v1/imports").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("FAILED"))
                .andExpect(jsonPath("$[0].accepted").value(1))
                .andExpect(jsonPath("$[0].errors").value(0));
        mvc.perform(get("/api/v1/transactions").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    private String aiAlert(String key, String externalId) throws Exception {
        when(ai.classify(any()))
                .thenReturn(Optional.of(new AiClassifier.Result(true, "synthetic-model-v1")));
        var tx =
                body(
                        submit(key, submission(externalId, "100", "SYNTHETIC-CASE-PRIVATE"))
                                .andExpect(status().isOk())
                                .andReturn());
        var alerts =
                body(mvc.perform(
                                        get("/api/v1/alerts")
                                                .header("Authorization", "Bearer " + operator))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("items");
        for (var a : alerts)
            if (a.path("source").asText().equals("AI")
                    && a.path("transactionId").asText().equals(tx.path("id").asText()))
                return a.path("id").asText();
        throw new AssertionError("No AI alert");
    }

    private ResultActions caseCreate(List<String> alerts) throws Exception {
        return call(
                post("/api/v1/cases"),
                operator,
                Map.of(
                        "title",
                        "Synthetic case",
                        "description",
                        "Synthetic investigation",
                        "alertIds",
                        alerts));
    }

    private JsonNode caseGet(String id) throws Exception {
        return body(
                mvc.perform(
                                get("/api/v1/cases/" + id)
                                        .header("Authorization", "Bearer " + operator))
                        .andExpect(status().isOk())
                        .andReturn());
    }

    @Test
    void adminSwitchPersistsAndRoutesSubscriptionThroughFallbackAndRecovery() throws Exception {
        active(true);
        String path = "/api/v1/platform/ai-connection";
        when(ai.connection()).thenReturn(new AiClassifier.Connection(true, true, "synthetic-switch-v1"));
        when(ai.classify(any())).thenReturn(Optional.of(new AiClassifier.Result(true, "synthetic-switch-v1")));
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        for (String forbidden : List.of(staff, sme, operator, investigator)) {
            mvc.perform(get(path).header("Authorization", "Bearer " + forbidden))
                    .andExpect(status().isForbidden());
            call(put(path), forbidden, Map.of("enabled", false, "version", 0))
                    .andExpect(status().isForbidden());
        }
        var initial = body(mvc.perform(get(path).header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.state").value("READY")).andReturn());
        long auditBefore = aiConnectionEvents.count();
        call(put(path), admin, Map.of("enabled", true, "version", initial.path("version").asLong()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.version").value(initial.path("version").asLong()));
        assertThat(aiConnectionEvents.count()).isEqualTo(auditBefore);
        for (var invalid : List.of(Map.of("enabled", "false", "version", 0),
                Map.of("enabled", false, "version", 0.5), Map.of("enabled", false, "version", -1),
                Map.of("enabled", false, "version", 0, "url", "http://example.test")))
            call(put(path), admin, invalid).andExpect(status().isBadRequest());
        String key = issue();
        submit(key, submission("switch-ai", "900000", "secret"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.detection.source").value("AI"));
        var disabled = body(call(put(path), admin,
                Map.of("enabled", false, "version", initial.path("version").asLong()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.state").value("DISABLED")).andReturn());
        try {
            call(put(path), admin, Map.of("enabled", true, "version", initial.path("version").asLong()))
                    .andExpect(status().isConflict());
            call(put(path), admin, Map.of("enabled", true)).andExpect(status().isBadRequest());
            clearInvocations(ai);
            var fallback = body(submit(key, submission("switch-fallback", "900000", "secret"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.detection.source").value("RULE_FALLBACK"))
                    .andReturn());
            String id = fallback.path("id").asText();
            call(post("/api/v1/transactions/" + id + "/recover-ai"), operator, Map.of())
                    .andExpect(status().isServiceUnavailable());
            verify(ai, never()).classify(any());
            var enabled = body(call(put(path), admin,
                    Map.of("enabled", true, "version", disabled.path("version").asLong()))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.state").value("READY")).andReturn());
            assertThat(enabled.path("version").asLong()).isGreaterThan(disabled.path("version").asLong());
            assertThat(aiConnectionEvents.count()).isEqualTo(auditBefore + 2);
            for (int i = 0; i < 2; i++)
                call(post("/api/v1/transactions/" + id + "/recover-ai"), operator, Map.of())
                        .andExpect(status().isOk()).andExpect(jsonPath("$.detection.source").value("AI"));
            mvc.perform(get("/api/v1/transactions/" + id).header("Authorization", "Bearer " + operator))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.attempts.length()").value(2));
        } finally {
            var current = body(mvc.perform(get(path).header("Authorization", "Bearer " + admin)).andReturn());
            call(put(path), admin, Map.of("enabled", true, "version", current.path("version").asLong()))
                    .andExpect(status().isOk());
        }
    }

    @Test
    void configurationUpdateRequiresThreeGatesAndPreservesActivation() throws Exception {
        active(false);
        String original = release.path("id").asText();
        String key = issue();
        var before =
                body(
                        submit(key, submission("before-update", "900000", "secret"))
                                .andExpect(status().isOk())
                                .andReturn());
        assertThat(before.path("detection").path("outcome").asText()).isEqualTo("ABNORMAL");
        var operation = operation();
        var candidate = candidate(definition.replace("800000", "2000000"));
        assertThat(operation().path("activeReleaseId").asText()).isEqualTo(original);
        var request =
                Map.of(
                        "baseReleaseId",
                        original,
                        "releaseId",
                        candidate.path("id").asText(),
                        "confirmationReference",
                        "Enterprise agreed revised threshold");
        for (String token : List.of(admin, sme, operator))
            call(post(wpath("/configuration/applications")), token, request)
                    .andExpect(status().isForbidden());
        var app =
                body(
                        call(post(wpath("/configuration/applications")), staff, request)
                                .andExpect(status().isCreated())
                                .andReturn());
        String path = applicationPath(app);
        call(post(path + "/apply"), sme, Map.of("version", 0, "accepted", true))
                .andExpect(status().isConflict());
        call(post(path + "/review"), staff, Map.of("version", 0, "approved", true))
                .andExpect(status().isForbidden());
        app = approve(app);
        assertThat(operation().path("activeReleaseId").asText()).isEqualTo(original);
        for (String token : List.of(admin, staff, operator))
            call(post(path + "/apply"), token, Map.of("version", 1, "accepted", true))
                    .andExpect(status().isForbidden());
        call(post(path + "/apply"), sme, Map.of("version", 0, "accepted", true))
                .andExpect(status().isConflict());
        call(post(path + "/apply"), sme, Map.of("version", 1, "accepted", false))
                .andExpect(status().isBadRequest());
        app = apply(app);
        assertThat(operation().path("activeReleaseId").asText())
                .isEqualTo(candidate.path("id").asText());
        assertThat(operation().path("activatedAt")).isEqualTo(operation.path("activatedAt"));
        var handover =
                body(
                        mvc.perform(
                                        get(wpath("/handover"))
                                                .header("Authorization", "Bearer " + sme))
                                .andExpect(status().isOk())
                                .andReturn());
        assertThat(handover.toString()).contains(original);
        submit(key, submission("after-update", "900000", "secret"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.detection.outcome").value("NORMAL"))
                .andExpect(jsonPath("$.detection.releaseId").value(candidate.path("id").asText()));
        apply(app);
        var history =
                body(
                        mvc.perform(get(path + "/history").header("Authorization", "Bearer " + sme))
                                .andExpect(status().isOk())
                                .andReturn());
        assertThat(history.path("items").findValuesAsText("action"))
                .containsExactly("SUBMITTED", "APPROVED", "APPLIED");
        assertThat(
                        jdbc.queryForObject(
                                "select count(*) from audit_events where object_id=? and"
                                    + " action='CONFIG_UPDATE_APPLIED'",
                                Long.class,
                                UUID.fromString(app.path("id").asText())))
                .isEqualTo(1L);
    }

    @Test
    void staleConfigurationCannotApplyAndNewTestedSubmissionSupersedesIt() throws Exception {
        active(false);
        var first = approve(application(candidate(definition.replace("800000", "2000000"))));
        var next = candidate(definition.replace("800000", "1500000"));
        call(
                        post(applicationPath(first) + "/apply"),
                        sme,
                        Map.of("version", first.path("version").asLong(), "accepted", true))
                .andExpect(status().isConflict());
        mvc.perform(get(applicationPath(first)).header("Authorization", "Bearer " + sme))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.blockingReason").value("DRAFT_CHANGED"));
        var replacement = application(next);
        mvc.perform(get(applicationPath(first)).header("Authorization", "Bearer " + sme))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUPERSEDED"));
        apply(approve(replacement));
        assertThat(operation().path("activeReleaseId").asText())
                .isEqualTo(next.path("id").asText());
    }

    @Test
    void returnedAndEnterpriseChangeRequestsLeaveProductionUnchanged() throws Exception {
        active(false);
        var candidate = candidate(definition.replace("800000", "2000000"));
        var app = application(candidate);
        call(post(applicationPath(app) + "/review"), admin, Map.of("version", 0, "approved", false))
                .andExpect(status().isBadRequest());
        call(
                        post(applicationPath(app) + "/review"),
                        admin,
                        Map.of(
                                "version",
                                0,
                                "approved",
                                false,
                                "comment",
                                "Provide review evidence"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RETURNED"));
        app = approve(application(candidate));
        var returned =
                body(
                        call(
                                        post(applicationPath(app) + "/changes"),
                                        sme,
                                        Map.of(
                                                "version",
                                                1,
                                                "comment",
                                                "Please revise the agreed threshold"))
                                .andExpect(status().isOk())
                                .andExpect(jsonPath("$.status").value("CHANGES_REQUESTED"))
                                .andReturn());
        call(
                        post(applicationPath(returned) + "/apply"),
                        sme,
                        Map.of("version", 2, "accepted", true))
                .andExpect(status().isConflict());
        assertThat(operation().path("activeReleaseId").asText())
                .isEqualTo(release.path("id").asText());
    }

    @Test
    void withdrawnReadinessAndCrossTenantReadsAreBlocked() throws Exception {
        active(false);
        var app = approve(application(candidate(definition.replace("800000", "2000000"))));
        String foreignAdmin =
                token(
                        Role.SME_ADMIN,
                        workspaces.saveAndFlush(
                                new Workspace(
                                        "foreign-" + UUID.randomUUID(),
                                        "Foreign enterprise",
                                        "Contact",
                                        "foreign@example.test",
                                        null)));
        mvc.perform(get(applicationPath(app)).header("Authorization", "Bearer " + foreignAdmin))
                .andExpect(status().isNotFound());
        var assignment =
                assignments.findByWorkspaceIdAndStaffId(workspace.getId(), staffId).orElseThrow();
        assignment.remove();
        assignments.saveAndFlush(assignment);
        mvc.perform(get(applicationPath(app)).header("Authorization", "Bearer " + sme))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.blockingReason").value("READINESS_REVOKED"));
        call(post(applicationPath(app) + "/apply"), sme, Map.of("version", 1, "accepted", true))
                .andExpect(status().isConflict());
        assertThat(operation().path("activeReleaseId").asText())
                .isEqualTo(release.path("id").asText());
    }

    @Test
    void historicalRecoveryDeduplicationAndSensitivitySurviveConfigurationCutover()
            throws Exception {
        active(true);
        String key = issue();
        String payload = submission("historical-update", "900000", "SYNTHETIC-PRIVATE");
        var accepted = body(submit(key, payload).andExpect(status().isOk()).andReturn());
        String id = accepted.path("id").asText();
        var updated =
                (com.fasterxml.jackson.databind.node.ObjectNode)
                        json.readTree(definition.replace("800000", "2000000"));
        ((com.fasterxml.jackson.databind.node.ObjectNode) updated.path("fields").get(0))
                .put("sensitive", true);
        ((com.fasterxml.jackson.databind.node.ObjectNode) updated.path("fields").get(1))
                .put("sensitive", false);
        var candidate = candidate(json.writeValueAsString(updated));
        apply(approve(application(candidate)));
        submit(key, payload)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.duplicate").value(true));
        submit(key, submission("historical-update", "900001", "SYNTHETIC-PRIVATE"))
                .andExpect(status().isConflict());
        var historical =
                mvc.perform(
                                get("/api/v1/transactions/" + id)
                                        .header("Authorization", "Bearer " + operator))
                        .andExpect(status().isOk())
                        .andReturn();
        assertThat(historical.getResponse().getContentAsString())
                .doesNotContain("SYNTHETIC-PRIVATE", "900000", "800000");
        mvc.perform(get("/api/v1/alerts").header("Authorization", "Bearer " + operator))
                .andExpect(status().isOk())
                .andExpect(
                        jsonPath("$.items[0].rules[0].conditions[0].expected").value("[REDACTED]"));
        when(ai.classify(any()))
                .thenReturn(Optional.of(new AiClassifier.Result(true, "synthetic-after-update")));
        call(post("/api/v1/transactions/" + id + "/recover-ai"), operator, Map.of())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.detection.releaseId").value(release.path("id").asText()));
        var attempts =
                body(mvc.perform(
                                        get("/api/v1/transactions/" + id)
                                                .header("Authorization", "Bearer " + operator))
                                .andExpect(status().isOk())
                                .andReturn())
                        .path("attempts");
        assertThat(attempts).hasSize(2);
        assertThat(attempts.findValuesAsText("releaseId"))
                .containsOnly(release.path("id").asText());
        submit(key, submission("new-after-update", "900000", "secret"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.detection.releaseId").value(candidate.path("id").asText()));
    }

    @Test
    void csvBatchKeepsOriginalReleaseWhenEnterpriseAppliesBetweenRows() throws Exception {
        active(false);
        String original = release.path("id").asText();
        var approved = approve(application(candidate(definition.replace("800000", "2000000"))));
        var rows = new java.util.concurrent.atomic.AtomicInteger();
        try (var executor = Executors.newSingleThreadExecutor()) {
            doAnswer(
                            invocation -> {
                                if (rows.incrementAndGet() == 2)
                                    executor.submit(
                                                    () -> {
                                                        apply(approved);
                                                        return null;
                                                    })
                                            .get(30, TimeUnit.SECONDS);
                                return invocation.callRealMethod();
                            })
                    .when(ingestion)
                    .importRow(any(), any(), any(), anyString(), any(), any());
            var batch =
                    body(
                            call(
                                            post("/api/v1/imports/csv"),
                                            operator,
                                            Map.of(
                                                    "csv",
                                                    "Id,Time,Total,Contact\nbatch-a,"
                                                            + transactionTime
                                                            + ",900000,a\nbatch-b,"
                                                            + transactionTime
                                                            + ",900000,b\n",
                                                    "idColumn",
                                                    "Id",
                                                    "timeColumn",
                                                    "Time"))
                                    .andExpect(status().isOk())
                                    .andReturn());
            assertThat(batch.path("releaseId").asText()).isEqualTo(original);
            assertThat(
                            jdbc.queryForList(
                                    "select release_id from ingested_transactions where"
                                        + " workspace_id=?",
                                    UUID.class,
                                    workspace.getId()))
                    .containsExactlyInAnyOrder(
                            UUID.fromString(original), UUID.fromString(original));
            assertThat(operation().path("activeReleaseId").asText())
                    .isEqualTo(approved.path("releaseId").asText());
        }
    }

    @Test
    void concurrentAcceptanceAppliesExactlyOnceAndOldRetriesCannotRewind() throws Exception {
        active(false);
        var app = approve(application(candidate(definition.replace("800000", "2000000"))));
        var ready = new CountDownLatch(2);
        var go = new CountDownLatch(1);
        try (var executor = Executors.newFixedThreadPool(2)) {
            Callable<Integer> accept =
                    () -> {
                        ready.countDown();
                        go.await(10, TimeUnit.SECONDS);
                        return call(
                                        post(applicationPath(app) + "/apply"),
                                        sme,
                                        Map.of(
                                                "version",
                                                app.path("version").asLong(),
                                                "accepted",
                                                true))
                                .andReturn()
                                .getResponse()
                                .getStatus();
                    };
            var first = executor.submit(accept);
            var second = executor.submit(accept);
            assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
            go.countDown();
            assertThat(List.of(first.get(30, TimeUnit.SECONDS), second.get(30, TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200, 409);
        }
        var applied =
                body(
                        mvc.perform(
                                        get(applicationPath(app))
                                                .header("Authorization", "Bearer " + sme))
                                .andExpect(status().isOk())
                                .andReturn());
        var next = candidate(definition.replace("800000", "1500000"));
        apply(approve(application(next)));
        apply(applied);
        assertThat(operation().path("activeReleaseId").asText())
                .isEqualTo(next.path("id").asText());
    }

    @Test
    void updatedMappingAffectsNewIdentitiesButOriginalJsonRetryStillWorks() throws Exception {
        active(false);
        String key = issue();
        String original = submission("original-format", "900000", "secret");
        submit(key, original).andExpect(status().isOk());
        var candidate = candidate(definition.replace("800000", "2000000"));
        // A release without explicit readiness must not enter the review workflow.
        jdbc.update(
                "update configuration_releases set readiness_at=null,readiness_by=null where id=?",
                UUID.fromString(candidate.path("id").asText()));
        call(
                        post(wpath("/configuration/applications")),
                        staff,
                        Map.of(
                                "baseReleaseId",
                                release.path("id").asText(),
                                "releaseId",
                                candidate.path("id").asText(),
                                "confirmationReference",
                                "Missing readiness"))
                .andExpect(status().isConflict());
        // Publish a fresh revision using a different input pointer and sample payload.
        String changed = definition.replace("800000", "2000000").replace("/total", "/payment");
        var next = candidate(changed, "payment");
        apply(approve(application(next)));
        submit(key, original)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.duplicate").value(true));
        submit(key, submission("new-old-format", "900000", "secret"))
                .andExpect(status().isBadRequest());
        submit(
                        key,
                        submission("new-new-format", "900000", "secret")
                                .replace("\"total\"", "\"payment\""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.detection.outcome").value("NORMAL"));
    }

    private JsonNode candidate(String config) throws Exception {
        return candidate(config, "total");
    }

    private JsonNode candidate(String config, String amountSource) throws Exception {
        var draft =
                body(
                        mvc.perform(
                                        get(wpath("/configuration/draft"))
                                                .header("Authorization", "Bearer " + staff))
                                .andExpect(status().isOk())
                                .andReturn());
        var saved =
                body(
                        call(
                                        put(wpath("/configuration/draft")),
                                        staff,
                                        Map.of(
                                                "version",
                                                draft.path("version").asLong(),
                                                "definition",
                                                json.readTree(config)))
                                .andExpect(status().isOk())
                                .andReturn());
        long version = saved.path("version").asLong();
        var jt =
                body(
                        call(
                                        post(wpath("/configuration/tests")),
                                        staff,
                                        Map.of(
                                                "version",
                                                version,
                                                "channel",
                                                "JSON",
                                                "rows",
                                                List.of(
                                                        Map.of(amountSource, "100"),
                                                        Map.of(amountSource, "3000000")),
                                                "expected",
                                                List.of("NORMAL", "ABNORMAL")))
                                .andExpect(status().isOk())
                                .andReturn());
        var ct =
                body(
                        call(
                                        post(wpath("/configuration/tests")),
                                        staff,
                                        Map.of(
                                                "version",
                                                version,
                                                "channel",
                                                "CSV",
                                                "csv",
                                                "Total,Contact\n100,\n3000000,\n",
                                                "expected",
                                                List.of("NORMAL", "ABNORMAL")))
                                .andExpect(status().isOk())
                                .andReturn());
        var result =
                body(
                        call(
                                        post(wpath("/configuration/releases")),
                                        staff,
                                        Map.of(
                                                "version",
                                                version,
                                                "jsonTestId",
                                                jt.path("receipt").path("id").asText(),
                                                "csvTestId",
                                                ct.path("receipt").path("id").asText(),
                                                "reviewNote",
                                                "Reviewed updated policy",
                                                "approved",
                                                true))
                                .andExpect(status().isOk())
                                .andReturn());
        call(
                        post(
                                wpath(
                                        "/configuration/releases/"
                                                + result.path("id").asText()
                                                + "/readiness")),
                        staff,
                        Map.of(
                                "reviewed",
                                true,
                                "confirmationReference",
                                "Updated policy verified"))
                .andExpect(status().isOk());
        return result;
    }

    private JsonNode operation() throws Exception {
        return body(
                mvc.perform(
                                get(wpath("/configuration/operation"))
                                        .header("Authorization", "Bearer " + sme))
                        .andExpect(status().isOk())
                        .andReturn());
    }

    private JsonNode application(JsonNode candidate) throws Exception {
        return body(
                call(
                                post(wpath("/configuration/applications")),
                                staff,
                                Map.of(
                                        "baseReleaseId",
                                        operation().path("activeReleaseId").asText(),
                                        "releaseId",
                                        candidate.path("id").asText(),
                                        "confirmationReference",
                                        "Enterprise agreed update"))
                        .andExpect(status().isCreated())
                        .andReturn());
    }

    private String applicationPath(JsonNode app) {
        return wpath("/configuration/applications/" + app.path("id").asText());
    }

    private JsonNode approve(JsonNode app) throws Exception {
        return body(
                call(
                                post(applicationPath(app) + "/review"),
                                admin,
                                Map.of("version", app.path("version").asLong(), "approved", true))
                        .andExpect(status().isOk())
                        .andReturn());
    }

    private JsonNode apply(JsonNode app) throws Exception {
        return body(
                call(
                                post(applicationPath(app) + "/apply"),
                                sme,
                                Map.of("version", app.path("version").asLong(), "accepted", true))
                        .andExpect(status().isOk())
                        .andReturn());
    }

    private void active(boolean subscription) throws Exception {
        call(
                        put(wpath("/configuration/draft")),
                        staff,
                        json.readTree("{\"definition\":" + definition + "}"))
                .andExpect(status().isOk());
        var jt =
                body(
                        call(
                                        post(wpath("/configuration/tests")),
                                        staff,
                                        json.readTree(
                                                "{\"version\":0,\"channel\":\"JSON\",\"rows\":[{\"total\":\"100\"},{\"total\":\"800000\"}],\"expected\":[\"NORMAL\",\"ABNORMAL\"]}"))
                                .andExpect(status().isOk())
                                .andReturn());
        var ct =
                body(
                        call(
                                        post(wpath("/configuration/tests")),
                                        staff,
                                        Map.of(
                                                "version",
                                                0,
                                                "channel",
                                                "CSV",
                                                "csv",
                                                "Total,Contact\n100,\n800000,\n",
                                                "expected",
                                                List.of("NORMAL", "ABNORMAL")))
                                .andExpect(status().isOk())
                                .andReturn());
        release =
                body(
                        call(
                                        post(wpath("/configuration/releases")),
                                        staff,
                                        Map.of(
                                                "version",
                                                0,
                                                "jsonTestId",
                                                jt.path("receipt").path("id").asText(),
                                                "csvTestId",
                                                ct.path("receipt").path("id").asText(),
                                                "reviewNote",
                                                "Synthetic review",
                                                "approved",
                                                true))
                                .andExpect(status().isOk())
                                .andReturn());
        call(
                        post(
                                wpath(
                                        "/configuration/releases/"
                                                + release.path("id").asText()
                                                + "/readiness")),
                        staff,
                        Map.of("confirmationReference", "Synthetic approval", "reviewed", true))
                .andExpect(status().isOk());
        var offer =
                offers.saveAndFlush(
                        new PlanOffer(
                                "Offer " + UUID.randomUUID(),
                                "Synthetic",
                                subscription ? PlanType.SUBSCRIPTION : PlanType.FREE,
                                subscription ? BigDecimal.valueOf(10000) : BigDecimal.ZERO,
                                subscription ? BigDecimal.valueOf(100000) : BigDecimal.ZERO,
                                "VND",
                                "Synthetic tax",
                                true));
        var allocation = new HashMap<String, Object>();
        allocation.put("offerId", offer.getId());
        allocation.put("offerVersion", 0);
        allocation.put("period", subscription ? "MONTH" : null);
        call(put(wpath("/initial-plan")), admin, allocation).andExpect(status().isOk());
        var h =
                body(
                        mvc.perform(
                                        get(wpath("/handover"))
                                                .header("Authorization", "Bearer " + sme))
                                .andExpect(status().isOk())
                                .andReturn());
        var approved =
                body(
                        call(
                                        post(wpath("/handover/review")),
                                        admin,
                                        Map.of(
                                                "version",
                                                h.path("version").asLong(),
                                                "releaseId",
                                                release.path("id").asText(),
                                                "approved",
                                                true))
                                .andExpect(status().isOk())
                                .andReturn());
        call(
                        post(wpath("/activation")),
                        sme,
                        Map.of(
                                "version",
                                approved.path("version").asLong(),
                                "releaseId",
                                release.path("id").asText(),
                                "accepted",
                                true))
                .andExpect(status().isOk());
        transactionTime = clockNow.plusMillis(1).toString();
    }

    private String issue() throws Exception {
        return body(call(post(wpath("/ingestion-keys")), staff, Map.of("label", "Synthetic sender"))
                        .andExpect(status().isCreated())
                        .andReturn())
                .path("apiKey")
                .asText();
    }

    private String submission(String id, String amount, String contact) throws Exception {
        return json.writeValueAsString(
                Map.of(
                        "transactionId",
                        id,
                        "occurredAt",
                        transactionTime,
                        "payload",
                        Map.of("total", amount, "contact", contact)));
    }

    private ResultActions submit(String key, String body) throws Exception {
        return mvc.perform(
                post("/api/v1/ingestion/transactions")
                        .header("X-API-Key", key)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body));
    }

    private String wpath(String suffix) {
        return "/api/v1/workspaces/" + workspace.getId() + suffix;
    }

    private ResultActions call(MockHttpServletRequestBuilder r, String token, Object body)
            throws Exception {
        return mvc.perform(
                r.header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(body)));
    }

    private JsonNode body(MvcResult r) throws Exception {
        return json.readTree(r.getResponse().getContentAsString());
    }

    private UUID subject(String token) throws Exception {
        return UUID.fromString(
                json.readTree(Base64.getUrlDecoder().decode(token.split("\\.")[1]))
                        .path("sub")
                        .asText());
    }

    private String token(Role role, Workspace w) throws Exception {
        var a =
                new Account(
                        "live-" + UUID.randomUUID(),
                        HASH,
                        role,
                        w == null ? null : w.getId(),
                        w == null ? null : w.getWorkspaceKey());
        a.changePassword(HASH);
        accounts.saveAndFlush(a);
        return login(a, w);
    }

    private String login(Account a, Workspace w) throws Exception {
        return body(mvc.perform(
                                post("/api/v1/auth/login")
                                        .contentType(MediaType.APPLICATION_JSON)
                                        .content(
                                                json.writeValueAsString(
                                                        new LoginRequest(
                                                                a.getLoginName(),
                                                                PASSWORD,
                                                                w == null
                                                                        ? LoginRequest.Portal
                                                                                .PLATFORM
                                                                        : LoginRequest.Portal
                                                                                .ENTERPRISE,
                                                                w == null
                                                                        ? null
                                                                        : w.getWorkspaceKey()))))
                        .andExpect(status().isOk())
                        .andReturn())
                .path("accessToken")
                .asText();
    }
}
