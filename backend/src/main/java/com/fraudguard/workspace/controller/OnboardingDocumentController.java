package com.fraudguard.workspace.controller;

import com.fraudguard.workspace.dto.response.DocumentResponse;
import com.fraudguard.workspace.service.OnboardingDocumentService;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.*;

@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}/documents")
@SecurityRequirement(name = "bearerAuth")
public class OnboardingDocumentController {
    private final OnboardingDocumentService service;

    public OnboardingDocumentController(OnboardingDocumentService service) {
        this.service = service;
    }

    @PostMapping(consumes = "multipart/form-data")
    public ResponseEntity<DocumentResponse> upload(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @RequestPart MultipartFile file)
            throws IOException {
        if (file.getSize() > 2097152)
            throw new ResponseStatusException(
                    HttpStatus.PAYLOAD_TOO_LARGE, "Document exceeds 2 MiB");
        return ResponseEntity.status(201)
                .cacheControl(CacheControl.noStore())
                .body(
                        service.upload(
                                actor(jwt),
                                session(jwt),
                                workspaceId,
                                file.getOriginalFilename(),
                                file.getBytes()));
    }

    @GetMapping
    public ResponseEntity<List<DocumentResponse>> list(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.list(actor(jwt), session(jwt), workspaceId, page, size));
    }

    @GetMapping("/{id}/content")
    public ResponseEntity<byte[]> download(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID id) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header("Content-Disposition", "attachment; filename=document-" + id)
                .header("X-Content-Type-Options", "nosniff")
                .body(service.download(actor(jwt), session(jwt), workspaceId, id));
    }

    private UUID actor(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }

    private UUID session(Jwt jwt) {
        return UUID.fromString(jwt.getId());
    }
}
