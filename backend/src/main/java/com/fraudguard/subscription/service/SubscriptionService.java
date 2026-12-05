package com.fraudguard.subscription.service;

import com.fraudguard.subscription.dto.request.SubscriptionRequests;
import com.fraudguard.subscription.dto.response.*;
import com.fraudguard.subscription.dto.response.SubscriptionResponses.*;
import com.fraudguard.workspace.dto.request.HandoverRequests.Activate;
import com.fraudguard.workspace.dto.response.HandoverStatus;
import java.time.Instant;
import java.util.*;

public interface SubscriptionService {
    Allocation allocate(UUID actor,UUID session,UUID workspace,SubscriptionRequests.Allocate request);
    Allocation allocation(UUID actor,UUID session,UUID workspace);
    HandoverStatus activate(UUID actor,UUID session,UUID workspace,Activate request);
    PlanOfferPage offers(UUID actor,UUID session,int page,int size);
    Current current(UUID actor,UUID session);
    Purchase purchase(UUID actor,UUID session,SubscriptionRequests.Purchase request,String clientIp);
    Purchase purchase(UUID actor,UUID session,UUID purchaseId);
    Purchases purchases(UUID actor,UUID session,int page,int size);
    Ipn notifyPayment(Map<String,List<String>> parameters);
    PaymentReturn paymentReturn(Map<String,List<String>> parameters);
    Purchase reconcile(UUID actor,UUID session,UUID purchaseId,String serverIp);
    Entitlement entitlement(UUID workspace,Instant at);
}
