package com.fraudguard.investigation.service;

import com.fraudguard.investigation.dto.request.CaseRequests;
import com.fraudguard.detection.dto.response.DetectionResponses.Alert;
import com.fraudguard.investigation.dto.response.CaseResponses.*;

import java.util.*;

public interface InvestigationService {
    Case create(UUID actor, UUID session, CaseRequests.Create request);

    Cases list(UUID actor, UUID session, int page, int size);

    Case get(UUID actor, UUID session, UUID id);

    List<Investigator> investigators(UUID actor, UUID session, UUID id);

    List<Alert> alerts(UUID actor, UUID session, UUID id);

    Case assign(UUID actor, UUID session, UUID id, CaseRequests.Assign request);

    Case start(UUID actor, UUID session, UUID id, CaseRequests.Start request);

    Case note(UUID actor, UUID session, UUID id, CaseRequests.Note request);

    Report submit(UUID actor, UUID session, UUID id, CaseRequests.Report request);

    Report submitWithAttachment(UUID actor, UUID session, UUID id, CaseRequests.Report request,
            String fileName, byte[] content);

    byte[] reportAttachment(UUID actor, UUID session, UUID id, UUID reportId);

    Case review(UUID actor, UUID session, UUID id, CaseRequests.Review request);

    List<Report> reports(UUID actor, UUID session, UUID id);

    List<Event> history(UUID actor, UUID session, UUID id);

    void requireTransactionAccess(
            UUID actor, UUID session, UUID workspace, UUID caseId, UUID transactionId);

    void requireRoleChangeSafe(UUID workspace, UUID account);

    Map<String, Long> counts(UUID workspace);

    Map<String, Long> periodCounts(UUID workspace, java.time.Instant from, java.time.Instant to);
}
