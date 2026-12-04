package com.fraudguard.workspace.service;

import com.fraudguard.workspace.dto.request.*;
import com.fraudguard.workspace.dto.response.*;
import java.util.UUID;

public interface ConsultationService {
    ConsultationReceipt create(CreateConsultationRequest request);
    ConsultationPage list(UUID actorId, UUID sessionId, String status, int page, int size);
    ConsultationResponse get(UUID actorId, UUID sessionId, UUID id);
    ConsultationResponse markConsulted(UUID actorId, UUID sessionId, UUID id, MarkConsultedRequest request);
}
