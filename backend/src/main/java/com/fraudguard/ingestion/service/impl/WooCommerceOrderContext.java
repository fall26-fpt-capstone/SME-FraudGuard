package com.fraudguard.ingestion.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

final class WooCommerceOrderContext {
    private WooCommerceOrderContext() {}

    static void enrich(JsonNode order, ObjectNode payload) {
        // Older three-field integrations remain valid; missing native context is never invented.
        if (order.has("line_items")) {
            var lines = array(order, "line_items");
            if (lines.isEmpty()) throw invalid();
            BigDecimal gross = BigDecimal.ZERO, net = BigDecimal.ZERO, quantity = BigDecimal.ZERO;
            Map<String, BigDecimal> quantities = new HashMap<>();
            for (var line : lines) {
                BigDecimal subtotal = money(line, "subtotal", false);
                BigDecimal total = money(line, "total", false);
                if (total.compareTo(subtotal) > 0) throw invalid();
                BigDecimal qty = integer(line.path("quantity"), true);
                String sku = line.path("sku").asText("").trim();
                String identity = !sku.isEmpty() ? "sku:" + sku
                        : "product:" + integer(line.path("product_id"), true).toPlainString()
                                + ":" + integer(line.path("variation_id"), false).toPlainString();
                quantities.merge(identity, qty, BigDecimal::add);
                gross = gross.add(subtotal);
                net = net.add(total);
                quantity = quantity.add(qty);
            }
            BigDecimal discount = gross.subtract(net);
            BigDecimal shipping = money(order, "shipping_total", false);
            BigDecimal tax = money(order, "total_tax", false);
            BigDecimal fees = BigDecimal.ZERO;
            for (var fee : array(order, "fee_lines")) fees = fees.add(money(fee, "total", true));
            put(payload, "gross_amount", gross);
            put(payload, "discount_amount", discount);
            put(payload, "shipping_amount", shipping);
            put(payload, "tax_amount", tax);
            put(payload, "fees_amount", fees);
            put(payload, "total_qty", quantity);
            put(payload, "max_sku_qty", Collections.max(quantities.values()));
            put(payload, "discount_pct", gross.signum() == 0 ? BigDecimal.ZERO
                    : discount.multiply(BigDecimal.valueOf(100)).divide(gross, 8, RoundingMode.HALF_UP));
            put(payload, "abs_total_delta", money(order, "total", false)
                    .subtract(net.add(shipping).add(tax).add(fees)).abs());
        }
        if (order.has("customer_id"))
            payload.put("customer_type", integer(order.path("customer_id"), false).signum() == 0
                    ? "guest" : "registered");
        for (String flag : List.of("wholesale_approved", "promo_approved", "gift_confirmed"))
            payload.put(flag, approval(order, "_fraudguard_" + flag));
        if (order.has("billing") && order.has("shipping")) {
            String buyer = name(order.path("billing"));
            String recipient = name(order.path("shipping"));
            if (!buyer.isEmpty() && !recipient.isEmpty())
                payload.put("recipient_mismatch", !buyer.equals(recipient));
        }
    }

    private static JsonNode array(JsonNode order, String key) {
        var value = order.path(key);
        if (!value.isArray()) throw invalid();
        return value;
    }

    private static BigDecimal money(JsonNode node, String key, boolean signed) {
        var value = node.path(key);
        if (!value.isTextual() || !value.textValue().matches(
                (signed ? "-?" : "") + "[0-9]{1,20}(\\.[0-9]{1,8})?")) throw invalid();
        return new BigDecimal(value.textValue());
    }

    private static BigDecimal integer(JsonNode node, boolean positive) {
        if (!node.isIntegralNumber() || !node.canConvertToLong()
                || node.longValue() < (positive ? 1 : 0)) throw invalid();
        return node.decimalValue();
    }

    private static boolean approval(JsonNode order, String key) {
        if (!order.has("meta_data")) return false;
        boolean found = false, approved = false;
        for (var meta : array(order, "meta_data")) {
            if (!key.equals(meta.path("key").asText())) continue;
            if (found) throw invalid();
            found = true;
            var value = meta.path("value");
            if (value.isBoolean()) approved = value.booleanValue();
            else if (value.isTextual() && Set.of("yes", "no").contains(value.textValue()))
                approved = "yes".equals(value.textValue());
            else throw invalid();
        }
        return approved;
    }

    private static String name(JsonNode address) {
        if (!address.isObject()) throw invalid();
        for (String field : List.of("first_name", "last_name")) {
            var value = address.path(field);
            if (value.isMissingNode() || value.isNull()) return "";
            if (!value.isTextual()) throw invalid();
            if (value.textValue().isBlank()) return "";
        }
        return Normalizer.normalize(address.path("first_name").textValue() + " "
                + address.path("last_name").textValue(), Normalizer.Form.NFC)
                .strip().replaceAll("\\s+", " ").toLowerCase(Locale.ROOT);
    }

    private static void put(ObjectNode payload, String key, BigDecimal value) {
        payload.put(key, value.stripTrailingZeros().toPlainString());
    }

    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid WooCommerce order context");
    }
}
