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
}
