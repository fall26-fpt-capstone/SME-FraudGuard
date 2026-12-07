package com.fraudguard.configuration.service;

import com.fraudguard.configuration.dto.request.ConfigurationRequests.*;
import com.fraudguard.configuration.dto.response.ConfigurationResponses.*;
import java.util.UUID;

public interface ConfigurationService {
    /** Trusted processing query: returns the latest explicitly accepted operational release. */
    Release operational(UUID workspace);
    /** Trusted query for a transaction/import's saved release, never a candidate draft. */
    Release retained(UUID workspace,UUID release);
    Draft get(UUID actor, UUID session, UUID workspace);
    Draft save(UUID actor, UUID session, UUID workspace, Save request);
    Preview preview(UUID actor, UUID session, UUID workspace, Samples request);
    Test test(UUID actor, UUID session, UUID workspace, Samples request);
    Receipt receipt(UUID actor, UUID session, UUID workspace, UUID test);
    ReceiptPage receipts(UUID actor, UUID session, UUID workspace, int page, int size);
    Release publish(UUID actor, UUID session, UUID workspace, Publish request);
    ReleasePage releases(UUID actor, UUID session, UUID workspace, int page, int size);
    Release release(UUID actor, UUID session, UUID workspace, UUID release);
    Release ready(UUID actor, UUID session, UUID workspace, UUID release, Ready request);
}
