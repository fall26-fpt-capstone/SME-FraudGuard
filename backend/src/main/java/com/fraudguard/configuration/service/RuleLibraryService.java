package com.fraudguard.configuration.service;

import com.fraudguard.configuration.dto.request.RuleLibraryRequest;
import com.fraudguard.configuration.dto.response.RuleLibraryResponse;

import java.util.*;

public interface RuleLibraryService {
    RuleLibraryResponse create(
            UUID actor, UUID session, UUID workspace, RuleLibraryRequest request);

    RuleLibraryResponse update(
            UUID actor, UUID session, UUID workspace, UUID id, RuleLibraryRequest request);

    RuleLibraryResponse get(UUID actor, UUID session, UUID workspace, UUID id);

    List<RuleLibraryResponse> list(UUID actor, UUID session, UUID workspace, int page, int size);

    void delete(UUID actor, UUID session, UUID workspace, UUID id, long version);
}
