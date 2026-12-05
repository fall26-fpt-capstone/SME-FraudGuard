package com.fraudguard.integration.payment.dto;

import java.math.BigDecimal;
import java.time.Instant;

public final class VnpayMessages {
    private VnpayMessages() { }
    public record Checkout(String reference, BigDecimal amountVnd, Instant createdAt, Instant expiresAt, String ipAddress) { }
    public record VerifiedPayment(String reference, long amountHundredths, String transactionNo,
                                  String responseCode, String transactionStatus, Instant paidAt, String orderInfo) {
        public boolean successful() { return responseCode.equals("00") && transactionStatus.equals("00"); }
        public boolean pending() { return transactionStatus.equals("01"); }
    }
}
