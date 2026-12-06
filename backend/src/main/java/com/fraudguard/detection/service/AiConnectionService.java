package com.fraudguard.detection.service;

import com.fraudguard.detection.dto.request.AiConnectionRequest;
import com.fraudguard.detection.dto.response.AiConnectionResponse;
import java.util.UUID;

public interface AiConnectionService {
    boolean enabled();
    AiConnectionResponse get(UUID actor, UUID session);
    AiConnectionResponse update(UUID actor, UUID session, AiConnectionRequest request);
}
