package com.fraudguard.workspace.service;

import com.fraudguard.workspace.dto.request.HandoverRequests.*;
import com.fraudguard.workspace.dto.response.*;
import java.util.UUID;

public interface HandoverService {
    HandoverStatus status(UUID actor, UUID session, UUID workspace);
    void configurationSaved(UUID actor, UUID session, UUID workspace, long draftVersion, long specificationVersion);
    void readinessRecorded(UUID actor, UUID session, UUID workspace, UUID release, long draftVersion, long specificationVersion);
    HandoverStatus review(UUID actor, UUID session, UUID workspace, Review request);
    HandoverStatus requestChanges(UUID actor, UUID session, UUID workspace, Change request);
    PlanWorkspace planWorkspace(UUID actor, UUID session, UUID workspace, boolean lock);
    PlanWorkspace lockForVerifiedPayment(UUID workspace);
    // Called by SubscriptionService inside the allocation/initial-term transaction; no separate HTTP activation route.
    HandoverStatus activate(UUID actor, UUID session, UUID workspace, Activate request);
}
