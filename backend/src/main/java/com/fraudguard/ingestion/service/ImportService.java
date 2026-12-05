package com.fraudguard.ingestion.service;

import com.fraudguard.ingestion.dto.request.IngestionRequests.Csv;
import com.fraudguard.ingestion.dto.response.ImportResponse;

import java.util.*;

public interface ImportService {
    ImportResponse csv(UUID actor, UUID session, Csv request);

    ImportResponse excel(UUID actor, UUID session, byte[] file, String idColumn, String timeColumn);

    ImportResponse get(UUID actor, UUID session, UUID id);

    List<ImportResponse> list(UUID actor, UUID session, int page, int size);
}
