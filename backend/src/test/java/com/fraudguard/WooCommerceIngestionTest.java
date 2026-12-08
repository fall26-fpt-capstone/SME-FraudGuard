package com.fraudguard;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.fraudguard.ingestion.dto.request.IngestionRequests.Submit;
import com.fraudguard.ingestion.dto.response.IngestionResponses.Receipt;
import com.fraudguard.ingestion.service.IngestionService;
import com.fraudguard.ingestion.service.impl.WooCommerceIngestionServiceImpl;

import org.junit.jupiter.api.*;
import org.mockito.ArgumentCaptor;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.Clock;
import com.fraudguard.ingestion.entity.MerchantConnection;
import com.fraudguard.ingestion.repository.MerchantConnectionRepository;
import com.fraudguard.integration.storage.service.PayloadProtector;
import java.util.*;

class WooCommerceIngestionTest {
    private final IngestionService ingestion = mock(IngestionService.class);
    private final UUID connection = UUID.randomUUID();
    private final String secret = "synthetic-webhook-secret-longer-than-32",
            source = "https://merchant.example/";
    private final UUID workspace=UUID.randomUUID();
    private final MerchantConnectionRepository connections=mock(MerchantConnectionRepository.class);
    private final PayloadProtector protector=mock(PayloadProtector.class);
    private final MerchantConnection configured=new MerchantConnection(connection,workspace,UUID.randomUUID(),"Shop",source,"encrypted",Instant.now());
    private final WooCommerceIngestionServiceImpl service=new WooCommerceIngestionServiceImpl(ingestion,connections,protector,Clock.systemUTC(),mock(com.fraudguard.workspace.service.HandoverService.class));
    @BeforeEach void configureConnection() {
        when(connections.workspaceForConnection(connection)).thenReturn(Optional.of(workspace));
        when(connections.findForUpdate(connection)).thenReturn(Optional.of(configured));
        when(protector.decrypt(workspace+":merchant-connection:"+connection,"encrypted")).thenReturn(secret);
    }

    private byte[] order(String paid, String status) {
        return ("{\"id\":11,\"status\":\""
                        + status
                        + "\",\"date_paid_gmt\":"
                        + paid
                        + ",\"total\":\"900000.00\",\"currency\":\"VND\",\"payment_method\":\"cod\",\"billing\":{\"email\":\"private@example.test\"}}")
                .getBytes(StandardCharsets.UTF_8);
    }

    private String sign(byte[] bytes) throws Exception {
        var mac = javax.crypto.Mac.getInstance("HmacSHA256");
        mac.init(
                new javax.crypto.spec.SecretKeySpec(
                        secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return Base64.getEncoder().encodeToString(mac.doFinal(bytes));
    }

    @Test
    void unpaidCodAndRefundsNeverEnterProduction() throws Exception {
        for (byte[] bytes :
                List.of(
                        order("null", "processing"),
                        order("\"2026-12-01T00:00:00\"", "refunded"))) {
            assertThat(
                            service.receive(connection, bytes, sign(bytes), source, "order.updated")
                                    .status())
                    .isEqualTo("IGNORED_NOT_PAID");
        }
        verify(ingestion, never()).submitMerchant(any(), any());
    }

    @Test
    void signedPaymentUsesUtcAndExplicitPayloadAllowlist() throws Exception {
        byte[] bytes = order("\"2026-12-01T00:00:00\"", "completed");
        when(ingestion.submitMerchant(any(), any()))
                .thenReturn(new Receipt(UUID.randomUUID(), "PROCESSED", false, null));
        service.receive(connection, bytes, sign(bytes), source, "order.updated");
        var capture = ArgumentCaptor.forClass(Submit.class);
        verify(ingestion).submitMerchant(any(), capture.capture());
        assertThat(capture.getValue().occurredAt())
                .isEqualTo(Instant.parse("2026-12-01T00:00:00Z"));
        assertThat(capture.getValue().transactionId())
                .isEqualTo("woocommerce:" + connection + ":11");
        assertThat(capture.getValue().payload().toString()).doesNotContain("private", "billing");
    }

    @Test
    void authenticationAndMalformedPayloadsFailClosed() throws Exception {
        byte[] bytes = order("\"bad-date\"", "completed");
        assertThatThrownBy(
                        () ->
                                service.receive(
                                        connection, bytes, "invalid", source, "order.updated"))
                .isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(
                        () ->
                                service.receive(
                                        connection, bytes, sign(bytes), "wrong", "order.updated"))
                .isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(
                        () ->
                                service.receive(
                                        connection, bytes, sign(bytes), source, "order.updated"))
                .isInstanceOf(ResponseStatusException.class);
        byte[] duplicate = "{\"id\":1,\"id\":2}".getBytes(StandardCharsets.UTF_8);
        assertThatThrownBy(
                        () ->
                                service.receive(
                                        connection,
                                        duplicate,
                                        sign(duplicate),
                                        source,
                                        "order.updated"))
                .isInstanceOf(ResponseStatusException.class);
        verify(ingestion, never()).submitMerchant(any(), any());
    }

    @Test
    void controllerEnforcesRawSignatureAndBodyLimit() throws Exception {
        var mvc =
                org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup(
                                new com.fraudguard.ingestion.controller
                                        .WooCommerceIngestionController(service))
                        .build();
        String route = "/api/v1/ingestion/woocommerce/" + connection;
        byte[] bytes = order("null", "processing");
        mvc.perform(
                        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(
                                        route)
                                .contentType("application/json")
                                .content(bytes))
                .andExpect(
                        org.springframework.test.web.servlet.result.MockMvcResultMatchers.status()
                                .isUnauthorized());
        mvc.perform(
                        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(
                                        route)
                                .contentType("application/json")
                                .content(bytes)
                                .header("X-WC-Webhook-Signature", sign(bytes))
                                .header("X-WC-Webhook-Source", source)
                                .header("X-WC-Webhook-Topic", "order.updated"))
                .andExpect(
                        org.springframework.test.web.servlet.result.MockMvcResultMatchers.status()
                                .isOk())
                .andExpect(
                        org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath(
                                        "$.status")
                                .value("IGNORED_NOT_PAID"));
        mvc.perform(
                        org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(
                                        route)
                                .contentType("application/json")
                                .content(new byte[262145]))
                .andExpect(
                        org.springframework.test.web.servlet.result.MockMvcResultMatchers.status()
                                .isPayloadTooLarge());
        verify(ingestion, never()).submitMerchant(any(), any());
    }

    @Test
    void disabledUnknownConnectionsAndMalformedPingsFailClosed() {
        configured.changeEnabled(false,Instant.now());
        assertThatThrownBy(() -> service.ping(connection,"webhook_id=5".getBytes()))
                .isInstanceOf(ResponseStatusException.class);
        configured.changeEnabled(true,Instant.now());
        for(String body:List.of("", "webhook_id=0", "webhook_id=2&webhook_id=3", "token=2"))
            assertThatThrownBy(() -> service.ping(connection,body.getBytes())).isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> service.ping(UUID.randomUUID(),"webhook_id=5".getBytes()))
                .isInstanceOf(ResponseStatusException.class);
        verifyNoInteractions(ingestion);
    }

    @Test
    void pingDoesNotIngestOrAuthenticate() {
        service.ping(connection, "webhook_id=5".getBytes(StandardCharsets.US_ASCII));
        verifyNoInteractions(ingestion);
    }
    private com.fasterxml.jackson.databind.node.ObjectNode nativeOrder() throws Exception {
        return (com.fasterxml.jackson.databind.node.ObjectNode) new com.fasterxml.jackson.databind.ObjectMapper().readTree("""
                {"id":12,"status":"completed","date_paid_gmt":"2026-12-01T00:00:00",
                 "total":"931000","currency":"VND","payment_method":"cod","customer_id":0,
                 "shipping_total":"25000","total_tax":"6000",
                 "line_items":[
                   {"sku":"FOOD","quantity":12,"subtotal":"600000","total":"540000"},
                   {"sku":"FOOD","quantity":13,"subtotal":"400000","total":"360000"}],
                 "fee_lines":[{"total":"10000"},{"total":"-10000"}],
                 "billing":{"first_name":"  An ","last_name":"NGUYỄN"},
                 "shipping":{"first_name":"an","last_name":"nguyễn"},
                 "meta_data":[],"wholesale_approved":true,"recipient_mismatch":true}
                """);
    }

    private com.fasterxml.jackson.databind.JsonNode submitNative(com.fasterxml.jackson.databind.JsonNode order)
            throws Exception {
        byte[] bytes = order.toString().getBytes(StandardCharsets.UTF_8);
        when(ingestion.submitMerchant(any(), any()))
                .thenReturn(new Receipt(UUID.randomUUID(), "PROCESSED", false, null));
        service.receive(connection, bytes, sign(bytes), source, "order.updated");
        var capture = ArgumentCaptor.forClass(Submit.class);
        verify(ingestion).submitMerchant(eq(workspace), capture.capture());
        return capture.getValue().payload();
    }

    @Test
    void nativeContextCalculatesMoneyAndAggregatesSkuWithoutLeakingCustomerData() throws Exception {
        var payload = submitNative(nativeOrder());
        assertThat(payload.size()).isEqualTo(17);
        assertThat(payload.path("gross_amount").asText()).isEqualTo("1000000");
        assertThat(payload.path("discount_amount").asText()).isEqualTo("100000");
        assertThat(payload.path("discount_pct").asText()).isEqualTo("10");
        assertThat(payload.path("tax_amount").asText()).isEqualTo("6000");
        assertThat(payload.path("fees_amount").asText()).isEqualTo("0");
        assertThat(payload.path("abs_total_delta").asText()).isEqualTo("0");
        assertThat(payload.path("total_qty").asText()).isEqualTo("25");
        assertThat(payload.path("max_sku_qty").asText()).isEqualTo("25");
        assertThat(payload.path("customer_type").asText()).isEqualTo("guest");
        assertThat(payload.path("wholesale_approved").booleanValue()).isFalse();
        assertThat(payload.path("recipient_mismatch").booleanValue()).isFalse();
        assertThat(payload.toString()).doesNotContain("first_name", "last_name", "NGUYỄN", "billing", "shipping\"");
    }

    @Test
    void protectedApprovalsRecipientAndProductFallbackUseNativeFields() throws Exception {
        var order = nativeOrder();
        order.put("customer_id", 7).put("total", "931002");
        ((com.fasterxml.jackson.databind.node.ObjectNode) order.path("shipping")).put("first_name", "Bình");
        ((com.fasterxml.jackson.databind.node.ArrayNode) order.path("meta_data"))
                .addObject().put("key", "_fraudguard_wholesale_approved").put("value", "yes");
        for (var line : order.path("line_items")) {
            ((com.fasterxml.jackson.databind.node.ObjectNode) line)
                    .put("sku", "").put("product_id", 3).put("variation_id", 0);
        }
        var payload = submitNative(order);
        assertThat(payload.path("wholesale_approved").booleanValue()).isTrue();
        assertThat(payload.path("recipient_mismatch").booleanValue()).isTrue();
        assertThat(payload.path("customer_type").asText()).isEqualTo("registered");
        assertThat(payload.path("abs_total_delta").asText()).isEqualTo("2");
        assertThat(payload.path("max_sku_qty").asText()).isEqualTo("25");
    }

    @Test
    void invalidNativeContextNeverReachesIngestion() throws Exception {
        for (String field : List.of("shipping_total", "total_tax", "customer_id", "fee_lines", "line_items")) {
            var order = nativeOrder();
            order.putNull(field);
            byte[] bytes = order.toString().getBytes(StandardCharsets.UTF_8);
            assertThatThrownBy(() -> service.receive(connection, bytes, sign(bytes), source, "order.updated"))
                    .isInstanceOf(ResponseStatusException.class);
        }
        var order = nativeOrder();
        var meta = (com.fasterxml.jackson.databind.node.ArrayNode) order.path("meta_data");
        meta.addObject().put("key", "_fraudguard_promo_approved").put("value", true);
        meta.addObject().put("key", "_fraudguard_promo_approved").put("value", false);
        byte[] bytes = order.toString().getBytes(StandardCharsets.UTF_8);
        assertThatThrownBy(() -> service.receive(connection, bytes, sign(bytes), source, "order.updated"))
                .isInstanceOf(ResponseStatusException.class);
        verify(ingestion, never()).submitMerchant(any(), any());
    }

    @Test
    void zeroGrossDoesNotDivideByZero() throws Exception {
        var order = nativeOrder();
        for (var line : order.path("line_items"))
            ((com.fasterxml.jackson.databind.node.ObjectNode) line).put("subtotal", "0").put("total", "0");
        assertThat(submitNative(order).path("discount_pct").asText()).isEqualTo("0");
    }

    @Test
    void setupPingWorksAfterServletHasParsedTheFormButRejectsAmbiguity() throws Exception {
        var mvc = org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup(
                new com.fraudguard.ingestion.controller.WooCommerceIngestionController(service)).build();
        String route = "/api/v1/ingestion/woocommerce/" + connection;
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(route)
                        .contentType("application/x-www-form-urlencoded").param("webhook_id", "5"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isOk())
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath("$.status").value("PING_ONLY"));
        for (String[] ids : List.of(new String[]{"5", "6"}, new String[]{"0"}, new String[]{"bad"}))
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(route)
                            .contentType("application/x-www-form-urlencoded").param("webhook_id", ids))
                    .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(route + "?webhook_id=5")
                        .contentType("application/x-www-form-urlencoded").param("webhook_id", "5"))
                .andExpect(org.springframework.test.web.servlet.result.MockMvcResultMatchers.status().isBadRequest());
        verifyNoInteractions(ingestion);
    }

    @Test
    void incompleteRecipientNamesDoNotRejectPaidOrdersOrInventMismatch() throws Exception {
        for (String address : List.of("billing", "shipping")) {
            for (String field : List.of("first_name", "last_name")) {
                for (String missing : List.of("absent", "null", "blank")) {
                    clearInvocations(ingestion);
                    var order = nativeOrder();
                    var name = (com.fasterxml.jackson.databind.node.ObjectNode) order.path(address);
                    if (missing.equals("absent")) name.remove(field);
                    else if (missing.equals("null")) name.putNull(field);
                    else name.put(field, "  ");
                    assertThat(submitNative(order).has("recipient_mismatch")).isFalse();
                }
            }
        }
    }

    @Test
    void malformedRecipientNameStillFailsBeforeIngestion() throws Exception {
        var order = nativeOrder();
        ((com.fasterxml.jackson.databind.node.ObjectNode) order.path("shipping")).put("first_name", 42);
        byte[] bytes = order.toString().getBytes(StandardCharsets.UTF_8);
        assertThatThrownBy(() -> service.receive(connection, bytes, sign(bytes), source, "order.updated"))
                .isInstanceOf(ResponseStatusException.class);
        verify(ingestion, never()).submitMerchant(any(), any());
    }
}
