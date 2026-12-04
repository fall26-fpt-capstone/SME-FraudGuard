package com.fraudguard.workspace.dto.response;

import java.util.List;

public record ConsultationPage(List<ConsultationResponse> items, int page, int size,
        long totalElements, int totalPages) { }
