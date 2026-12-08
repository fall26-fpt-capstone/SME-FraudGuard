package com.fraudguard.ingestion.service.impl;

import com.fasterxml.jackson.core.*;
import com.fasterxml.jackson.databind.*;
import com.fraudguard.ingestion.dto.request.IngestionRequests.Submit;
import com.fraudguard.ingestion.dto.response.MerchantReceipt;
import com.fraudguard.ingestion.service.*;

import com.fraudguard.ingestion.entity.MerchantConnection;
import com.fraudguard.ingestion.repository.MerchantConnectionRepository;
import com.fraudguard.integration.storage.service.PayloadProtector;
import com.fraudguard.workspace.service.HandoverService;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.util.*;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

@Service
@Transactional
public class WooCommerceIngestionServiceImpl implements WooCommerceIngestionService {
    private final IngestionService ingestion;
    private final MerchantConnectionRepository connections;
    private final PayloadProtector protector;
    private final Clock clock;
    private final HandoverService handover;
    private final ObjectMapper json =
            new ObjectMapper(
                            JsonFactory.builder()
                                    .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
                                    .streamReadConstraints(
                                            StreamReadConstraints.builder()
                                                    .maxNestingDepth(20)
                                                    .maxNumberLength(100)
                                                    .build())
                                    .build())
                    .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

    public WooCommerceIngestionServiceImpl(IngestionService ingestion, MerchantConnectionRepository connections,
            PayloadProtector protector, Clock clock, HandoverService handover) {
        this.ingestion=ingestion; this.connections=connections; this.protector=protector; this.clock=clock; this.handover=handover;
    }

    public MerchantReceipt receive(
            UUID connection, byte[] body, String signature, String source, String topic) {
        var configured = check(connection);
        byte[] secret = protector.decrypt(configured.getWorkspaceId()+":merchant-connection:"+connection,
                configured.getProtectedSecret()).getBytes(StandardCharsets.UTF_8);
        if (body.length > 262144)
            throw error(HttpStatus.PAYLOAD_TOO_LARGE, "Webhook exceeds 256 KiB");
        try {
            var mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret, "HmacSHA256"));
            if (signature == null
                    || !MessageDigest.isEqual(
                            mac.doFinal(body), Base64.getDecoder().decode(signature)))
                throw error(HttpStatus.UNAUTHORIZED, "Invalid webhook signature");
        } catch (IllegalArgumentException ex) {
            throw error(HttpStatus.UNAUTHORIZED, "Invalid webhook signature");
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("Webhook cryptography unavailable");
        }
        if (!configured.getSourceUrl().equals(source)
                || !Set.of("order.created", "order.updated").contains(topic == null ? "" : topic))
            throw error(HttpStatus.BAD_REQUEST, "Expected configured source and order event");
        JsonNode order;
        try {
            order = json.readTree(body);
        } catch (Exception ex) {
            throw error(HttpStatus.BAD_REQUEST, "Invalid order JSON");
        }
        if (order == null
                || !order.isObject()
                || !order.path("id").isIntegralNumber()
                || !order.path("id").canConvertToLong()
                || order.path("id").longValue() <= 0)
            throw error(HttpStatus.BAD_REQUEST, "Expected a positive WooCommerce order ID");
        String state = order.path("status").asText();
        // COD processing alone does not prove payment. Trust only paid timestamps from the signed
        // merchant.
        if (!Set.of("processing", "completed").contains(state)
                || order.path("date_paid_gmt").isNull()
                || order.path("date_paid_gmt").isMissingNode())
            return received(configured, new MerchantReceipt("IGNORED_NOT_PAID", null));
        Instant paid;
        try {
            paid =
                    LocalDateTime.parse(order.path("date_paid_gmt").textValue())
                            .toInstant(ZoneOffset.UTC);
        } catch (Exception ex) {
            throw error(HttpStatus.BAD_REQUEST, "Invalid UTC payment timestamp");
        }
        String total = order.path("total").asText(),
                currency = order.path("currency").asText(),
                method = order.path("payment_method").asText();
        if (!order.path("total").isTextual()
                || !total.matches("[0-9]{1,20}(\\.[0-9]{1,8})?")
                || !currency.matches("[A-Z]{3}")
                || !method.matches("[a-zA-Z0-9_-]{1,100}"))
            throw error(
                    HttpStatus.BAD_REQUEST,
                    "Invalid paid order amount, currency or payment method");
        var payload =
                json.createObjectNode()
                        .put("total", total)
                        .put("currency", currency)
                        .put("paymentMethod", method);
        WooCommerceOrderContext.enrich(order, payload);
        var receipt =
                ingestion.submitMerchant(
                        configured.getWorkspaceId(),
                        new Submit(
                                "woocommerce:" + connection + ":" + order.path("id").longValue(),
                                paid,
                                payload));
        return received(configured, new MerchantReceipt(receipt.status(), receipt));
    }

    public void ping(UUID connection, byte[] body) {
        var configured=check(connection);
        if (!new String(body, StandardCharsets.US_ASCII).matches("webhook_id=[1-9][0-9]{0,18}"))
            throw error(HttpStatus.BAD_REQUEST, "Invalid setup ping");
        configured.ping(clock.instant());
        connections.saveAndFlush(configured);
    }

    private MerchantReceipt received(MerchantConnection configured, MerchantReceipt receipt) {
        configured.received(clock.instant(), receipt.status());
        connections.saveAndFlush(configured);
        return receipt;
    }

    private MerchantConnection check(UUID id) {
        UUID workspace=connections.workspaceForConnection(id)
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Merchant connection not found"));
        // Management and delivery take the enterprise lock before the connection lock.
        handover.lockForVerifiedPayment(workspace);
        return connections.findForUpdate(id).filter(MerchantConnection::isEnabled)
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Merchant connection not found"));
    }

    private ResponseStatusException error(HttpStatus status, String text) {
        return new ResponseStatusException(status, text);
    }
}
