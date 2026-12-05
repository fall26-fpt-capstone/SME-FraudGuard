package com.fraudguard.workspace.service.impl;

import com.fasterxml.jackson.databind.*;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.integration.storage.service.PayloadProtector;
import com.fraudguard.workspace.dto.response.DocumentResponse;
import com.fraudguard.workspace.entity.OnboardingDocument;
import com.fraudguard.workspace.repository.*;
import com.fraudguard.workspace.service.*;

import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.util.*;

@Service
@Transactional
public class OnboardingDocumentServiceImpl implements OnboardingDocumentService {
    private final WorkspaceService access;
    private final WorkspaceRepository workspaces;
    private final OnboardingDocumentRepository documents;
    private final PayloadProtector protector;
    private final AuditService audit;
    private final ObjectMapper json;
    private final Clock clock;

    public OnboardingDocumentServiceImpl(
            WorkspaceService access,
            WorkspaceRepository workspaces,
            OnboardingDocumentRepository documents,
            PayloadProtector protector,
            AuditService audit,
            ObjectMapper json,
            Clock clock) {
        this.access = access;
        this.workspaces = workspaces;
        this.documents = documents;
        this.protector = protector;
        this.audit = audit;
        this.json = json;
        this.clock = clock;
    }

    public DocumentResponse upload(
            UUID actor, UUID session, UUID workspace, String name, byte[] bytes) {
        access.requireConfigurationAccess(actor, session, workspace, false);
        workspaces.findForUpdate(workspace).orElseThrow(this::missing);
        access.requireConfigurationAccess(actor, session, workspace, false);
        if (name == null
                || name.length() > 200
                || name.contains("/")
                || name.contains("\\")
                || name.chars().anyMatch(c -> c < 32)
                || !name.toLowerCase(Locale.ROOT).matches(".+\\.(pdf|docx|txt|png|jpe?g)")
                || bytes.length == 0
                || bytes.length > 2097152)
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Provide a named PDF, DOCX, TXT, PNG or JPEG document up to 2 MiB");
        UUID id = UUID.randomUUID();
        String envelope;
        try {
            envelope =
                    json.writeValueAsString(
                            Map.of(
                                    "name",
                                    name,
                                    "content",
                                    Base64.getEncoder().encodeToString(bytes)));
        } catch (Exception e) {
            throw new IllegalStateException("Document could not be encoded");
        }
        var document =
                documents.saveAndFlush(
                        new OnboardingDocument(
                                id,
                                workspace,
                                actor,
                                bytes.length,
                                protector.encrypt(context(workspace, id), envelope),
                                clock.instant()));
        audit.record(workspace, actor, "ONBOARDING_DOCUMENT_UPLOADED", id);
        return view(document);
    }

    public List<DocumentResponse> list(
            UUID actor, UUID session, UUID workspace, int page, int size) {
        access.requireConfigurationAccess(actor, session, workspace, false);
        if (page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid pagination");
        return documents
                .findByWorkspaceIdOrderByUploadedAtDescIdDesc(workspace, PageRequest.of(page, size))
                .getContent()
                .stream()
                .map(this::view)
                .toList();
    }

    public byte[] download(UUID actor, UUID session, UUID workspace, UUID id) {
        access.requireConfigurationAccess(actor, session, workspace, false);
        var document = documents.findByIdAndWorkspaceId(id, workspace).orElseThrow(this::missing);
        audit.record(workspace, actor, "ONBOARDING_DOCUMENT_DOWNLOADED", id);
        return Base64.getDecoder().decode(read(document).path("content").asText());
    }

    private DocumentResponse view(OnboardingDocument d) {
        return new DocumentResponse(
                d.getId(),
                read(d).path("name").asText(),
                d.getByteSize(),
                d.getUploadedBy(),
                d.getUploadedAt());
    }

    private JsonNode read(OnboardingDocument d) {
        try {
            return json.readTree(
                    protector.decrypt(
                            context(d.getWorkspaceId(), d.getId()), d.getProtectedDocument()));
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new IllegalStateException("Protected document could not be read");
        }
    }

    private String context(UUID workspace, UUID id) {
        return workspace + ":document:" + id;
    }

    private ResponseStatusException missing() {
        return new ResponseStatusException(HttpStatus.NOT_FOUND, "Document not found");
    }
}
