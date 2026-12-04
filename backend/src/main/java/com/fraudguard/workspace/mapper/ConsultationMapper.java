package com.fraudguard.workspace.mapper;

import com.fraudguard.workspace.dto.response.ConsultationResponse;
import com.fraudguard.workspace.entity.ConsultationRequest;

public final class ConsultationMapper {
    private ConsultationMapper() { }

    public static ConsultationResponse response(ConsultationRequest request) {
        return new ConsultationResponse(request.getId(), request.getEnterpriseName(), request.getContactName(),
                request.getContactEmail(), request.getContactPhone(), request.getWebsite(), request.getMessage(),
                request.getStatus(), request.getVersion(), request.getCreatedAt(), request.getUpdatedAt(),
                request.getConsultedAt(), request.getConsultedBy());
    }
}
