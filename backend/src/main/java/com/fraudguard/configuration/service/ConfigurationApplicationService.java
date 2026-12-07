package com.fraudguard.configuration.service;

import com.fraudguard.configuration.dto.request.ConfigurationApplicationRequests.*;
import com.fraudguard.configuration.dto.response.ConfigurationApplicationResponses.*;

import java.util.UUID;

public interface ConfigurationApplicationService {
    Operation operation(UUID actor, UUID session, UUID workspace);

    Application submit(UUID actor, UUID session, UUID workspace, Submit request);

    Application get(UUID actor, UUID session, UUID workspace, UUID id);

    Applications list(UUID actor, UUID session, UUID workspace, int page, int size);

    Application review(UUID actor, UUID session, UUID workspace, UUID id, Review request);

    Application changes(UUID actor, UUID session, UUID workspace, UUID id, Changes request);

    Application apply(UUID actor, UUID session, UUID workspace, UUID id, Apply request);

    History history(UUID actor, UUID session, UUID workspace, UUID id, int page, int size);
}
