package com.fraudguard.workspace.service;

import com.fraudguard.workspace.dto.response.DocumentResponse;

import java.util.*;

public interface OnboardingDocumentService {
    DocumentResponse upload(
            UUID actor, UUID session, UUID workspace, String fileName, byte[] content);

    List<DocumentResponse> list(UUID actor, UUID session, UUID workspace, int page, int size);

    byte[] download(UUID actor, UUID session, UUID workspace, UUID id);
}
