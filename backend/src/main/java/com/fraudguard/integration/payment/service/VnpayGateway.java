package com.fraudguard.integration.payment.service;

import com.fraudguard.integration.payment.dto.VnpayMessages.*;
import java.time.Instant;
import java.util.*;

public interface VnpayGateway {
    boolean enabled();
    String merchantCode();
    String checkoutUrl(Checkout checkout);
    VerifiedPayment verify(Map<String, List<String>> parameters);
    VerifiedPayment query(String reference, Instant transactionCreatedAt, String ipAddress);
}
