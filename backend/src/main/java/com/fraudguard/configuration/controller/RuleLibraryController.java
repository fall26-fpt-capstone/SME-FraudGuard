package com.fraudguard.configuration.controller;

import com.fraudguard.configuration.dto.request.RuleLibraryRequest;
import com.fraudguard.configuration.dto.response.RuleLibraryResponse;
import com.fraudguard.configuration.service.RuleLibraryService;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;

import jakarta.validation.Valid;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}/rules")
@SecurityRequirement(name = "bearerAuth")
public class RuleLibraryController {
    private final RuleLibraryService service;

    public RuleLibraryController(RuleLibraryService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<RuleLibraryResponse> create(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @Valid @RequestBody RuleLibraryRequest request) {
        return ResponseEntity.status(201)
                .cacheControl(CacheControl.noStore())
                .body(service.create(actor(jwt), session(jwt), workspaceId, request));
    }

    @GetMapping
    public ResponseEntity<List<RuleLibraryResponse>> list(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return response(service.list(actor(jwt), session(jwt), workspaceId, page, size));
    }

    @GetMapping("/{id}")
    public ResponseEntity<RuleLibraryResponse> get(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID id) {
        return response(service.get(actor(jwt), session(jwt), workspaceId, id));
    }

    @PutMapping("/{id}")
    public ResponseEntity<RuleLibraryResponse> update(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID id,
            @Valid @RequestBody RuleLibraryRequest request) {
        return response(service.update(actor(jwt), session(jwt), workspaceId, id, request));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID id,
            @RequestParam long version) {
        service.delete(actor(jwt), session(jwt), workspaceId, id, version);
        return ResponseEntity.noContent().build();
    }

    private UUID actor(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }

    private UUID session(Jwt jwt) {
        return UUID.fromString(jwt.getId());
    }

    private <T> ResponseEntity<T> response(T value) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value);
    }
}
