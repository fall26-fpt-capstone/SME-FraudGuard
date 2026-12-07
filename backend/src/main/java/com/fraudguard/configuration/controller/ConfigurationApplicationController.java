package com.fraudguard.configuration.controller;

import com.fraudguard.configuration.dto.request.ConfigurationApplicationRequests.*;
import com.fraudguard.configuration.dto.response.ConfigurationApplicationResponses.*;
import com.fraudguard.configuration.service.ConfigurationApplicationService;

import jakarta.validation.Valid;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}/configuration")
@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "bearerAuth")
public class ConfigurationApplicationController {
    private final ConfigurationApplicationService service;

    public ConfigurationApplicationController(ConfigurationApplicationService service) {
        this.service = service;
    }

    @GetMapping("/operation")
    public ResponseEntity<Operation> operation(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID workspaceId) {
        return response(service.operation(actor(jwt), session(jwt), workspaceId));
    }

    @PostMapping("/applications")
    public ResponseEntity<Application> submit(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @Valid @RequestBody Submit request) {
        return ResponseEntity.status(201)
                .cacheControl(CacheControl.noStore())
                .body(service.submit(actor(jwt), session(jwt), workspaceId, request));
    }

    @GetMapping("/applications")
    public ResponseEntity<Applications> list(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return response(service.list(actor(jwt), session(jwt), workspaceId, page, size));
    }

    @GetMapping("/applications/{id}")
    public ResponseEntity<Application> get(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID id) {
        return response(service.get(actor(jwt), session(jwt), workspaceId, id));
    }

    @PostMapping("/applications/{id}/review")
    public ResponseEntity<Application> review(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID id,
            @Valid @RequestBody Review request) {
        return response(service.review(actor(jwt), session(jwt), workspaceId, id, request));
    }

    @PostMapping("/applications/{id}/changes")
    public ResponseEntity<Application> changes(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID id,
            @Valid @RequestBody Changes request) {
        return response(service.changes(actor(jwt), session(jwt), workspaceId, id, request));
    }

    @PostMapping("/applications/{id}/apply")
    public ResponseEntity<Application> apply(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID id,
            @Valid @RequestBody Apply request) {
        return response(service.apply(actor(jwt), session(jwt), workspaceId, id, request));
    }

    @GetMapping("/applications/{id}/history")
    public ResponseEntity<History> history(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return response(service.history(actor(jwt), session(jwt), workspaceId, id, page, size));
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
