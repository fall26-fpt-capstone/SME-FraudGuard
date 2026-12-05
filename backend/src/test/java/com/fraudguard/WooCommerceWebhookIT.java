package com.fraudguard;

import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.*;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.config.import=", "auth.jwt.secret=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
        "sandbox.woocommerce.enabled=true", "sandbox.woocommerce.connection-id=18735a59-6384-4653-9086-aa318f83c345",
        "sandbox.woocommerce.secret=Synthetic-woo-test-secret-32-characters",
        "sandbox.woocommerce.source=http://localhost:8088/"})
@ActiveProfiles("local")
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@Testcontainers(disabledWithoutDocker = true)
class WooCommerceWebhookIT {
    @Container @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");
    private static final String PATH = "/api/v1/sandbox/webhooks/woocommerce/18735a59-6384-4653-9086-aa318f83c345";
    private static final String SECRET = "Synthetic-woo-test-secret-32-characters";
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;

    private String order() { return "{\"id\":42,\"billing\":{\"email\":\"private@example.test\"},\"test\":\"" + UUID.randomUUID() + "\"}"; }
    private String signature(String body) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return Base64.getEncoder().encodeToString(mac.doFinal(body.getBytes(StandardCharsets.UTF_8)));
    }
    private ResultActions send(String body) throws Exception {
        return mvc.perform(post(PATH).contentType("application/json").content(body)
                .header("X-WC-Webhook-Signature", signature(body))
                .header("X-WC-Webhook-Delivery-ID", UUID.randomUUID().toString())
                .header("X-WC-Webhook-Source", "http://localhost:8088/")
                .header("X-WC-Webhook-Topic", "order.created"));
    }
    private long count() { return jdbc.queryForObject("SELECT count(*) FROM sandbox_webhook_receipts", Long.class); }

    @Test void persistsOnlyMetadataAndReturnsKnownReceiptForReplay() throws Exception {
        String body = order();
        String first = send(body).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("RECEIVED_FOR_TESTING"))
                .andExpect(jsonPath("$.duplicate").value(false)).andExpect(jsonPath("$.sourceOrderId").value(42))
                .andExpect(header().string("Cache-Control", "no-store")).andReturn().getResponse().getContentAsString();
        String id = new com.fasterxml.jackson.databind.ObjectMapper().readTree(first).path("id").asText();
        send(body).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(id)).andExpect(jsonPath("$.duplicate").value(true));
        assertThat(jdbc.queryForList("SELECT column_name FROM information_schema.columns WHERE table_name='sandbox_webhook_receipts'", String.class))
                .containsExactlyInAnyOrder("id", "connection_id", "payload_sha256", "source_order_id", "received_at");
    }

    @Test void rejectsMissingMalformedAndTamperedSignaturesWithoutSaving() throws Exception {
        long before = count(); String body = order();
        for (String sig : List.of("", "not-base64", signature(body + " "))) {
            mvc.perform(post(PATH).contentType("application/json").content(body).header("X-WC-Webhook-Signature", sig))
                    .andExpect(status().isUnauthorized());
        }
        mvc.perform(post(PATH).contentType("application/json").content(body)).andExpect(status().isUnauthorized());
        assertThat(count()).isEqualTo(before);
    }

    @Test void rejectsWrongSourceTopicConnectionAndMalformedOrders() throws Exception {
        long before = count(); String body = order();
        mvc.perform(post(PATH).contentType("application/json").content(body).header("X-WC-Webhook-Signature", signature(body))
                .header("X-WC-Webhook-Source", "http://other.test/").header("X-WC-Webhook-Topic", "order.created"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(PATH).contentType("application/json").content(body).header("X-WC-Webhook-Signature", signature(body))
                .header("X-WC-Webhook-Source", "http://localhost:8088/").header("X-WC-Webhook-Topic", "order.updated"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(PATH.replace("18735a59", "28735a59")).contentType("application/json").content(body))
                .andExpect(status().isNotFound());
        for (String invalid : List.of("{", "null", "{}", "{\"id\":-1}", "{\"id\":1.5}", "{\"id\":1,\"id\":2}", "{\"id\":1} {}"))
            send(invalid).andExpect(status().isBadRequest());
        assertThat(count()).isEqualTo(before);
    }

    @Test void setupPingProvesOnlyReachabilityAndDoesNotSave() throws Exception {
        long before = count();
        mvc.perform(post(PATH).contentType("application/x-www-form-urlencoded").content("webhook_id=1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PING_ONLY"));
        mvc.perform(post(PATH).contentType("application/x-www-form-urlencoded").content("webhook_id=1&payload=bad"))
                .andExpect(status().isBadRequest());
        assertThat(count()).isEqualTo(before);
    }

    @Test void rejectsOversizedBodyAndUnrelatedRoutesStayAuthenticated() throws Exception {
        mvc.perform(post(PATH).contentType("application/json").content(" ".repeat(262145)))
                .andExpect(status().isPayloadTooLarge());
        mvc.perform(get("/api/v1/workspaces")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/ingest/transactions").contentType("application/json").content("{}"))
                .andExpect(status().isUnauthorized());
    }

    @Test void concurrentDeliveriesCreateOneReceipt() throws Exception {
        String body = order(); long before = count();
        try (ExecutorService pool = Executors.newFixedThreadPool(2)) {
            CountDownLatch start = new CountDownLatch(1);
            Callable<String> delivery = () -> { start.await(); return send(body).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(); };
            Future<String> first = pool.submit(delivery), second = pool.submit(delivery); start.countDown();
            var json = new com.fasterxml.jackson.databind.ObjectMapper();
            assertThat(json.readTree(first.get(20, TimeUnit.SECONDS)).path("id").asText())
                    .isEqualTo(json.readTree(second.get(20, TimeUnit.SECONDS)).path("id").asText());
        }
        assertThat(count()).isEqualTo(before + 1);
    }
}
