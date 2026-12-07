package com.fraudguard.member.controller;

import com.fraudguard.auth.dto.response.PersonnelResponse;
import com.fraudguard.member.dto.request.PersonnelRequests.*;
import com.fraudguard.member.service.PersonnelService;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;

import jakarta.validation.Valid;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.*;

@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}/personnel")
@SecurityRequirement(name = "bearerAuth")
public class PersonnelController {
    private final PersonnelService service;

    public PersonnelController(PersonnelService service) {
        this.service = service;
    }

    @PostMapping("/administrator-replacement")
    public ResponseEntity<PersonnelResponse> replace(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @Valid @RequestBody ReplaceAdministrator request) {
        return response(
                service.replaceAdministrator(actor(jwt), session(jwt), workspaceId, request));
    }

    @GetMapping
    public ResponseEntity<List<PersonnelResponse>> list(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID workspaceId) {
        return response(service.list(actor(jwt), session(jwt), workspaceId));
    }

    @GetMapping("/{memberId}/history")
    public ResponseEntity<List<com.fraudguard.auth.dto.response.AccountHistoryResponse>> history(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID memberId) {
        return response(service.history(actor(jwt), session(jwt), workspaceId, memberId));
    }

    @PostMapping
    public ResponseEntity<PersonnelResponse> create(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @Valid @RequestBody Create request) {
        return ResponseEntity.status(201)
                .cacheControl(CacheControl.noStore())
                .body(service.create(actor(jwt), session(jwt), workspaceId, request));
    }

    @PatchMapping("/{memberId}")
    public ResponseEntity<PersonnelResponse> change(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID memberId,
            @Valid @RequestBody Change request) {
        return response(service.change(actor(jwt), session(jwt), workspaceId, memberId, request));
    }

    @PostMapping("/{memberId}/unlock")
    public ResponseEntity<PersonnelResponse> unlock(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,
            @PathVariable UUID memberId,@Valid @RequestBody Lifecycle request) {
        return response(service.unlock(actor(jwt),session(jwt),workspaceId,memberId,request));
    }
    @DeleteMapping("/{memberId}")
    public ResponseEntity<PersonnelResponse> delete(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,
            @PathVariable UUID memberId,@Valid @RequestBody Lifecycle request) {
        return response(service.delete(actor(jwt),session(jwt),workspaceId,memberId,request));
    }

    @PostMapping("/{memberId}/setup-request")
    public ResponseEntity<PersonnelResponse> requestSetup(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID memberId,
            @Valid @RequestBody Version request) {
        return response(
                service.setup(actor(jwt), session(jwt), workspaceId, memberId, request, false));
    }

    @PostMapping("/{memberId}/setup-delivery")
    public ResponseEntity<PersonnelResponse> deliver(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID memberId,
            @Valid @RequestBody Version request) {
        return response(
                service.setup(actor(jwt), session(jwt), workspaceId, memberId, request, true));
    }

    @GetMapping("/{memberId}/field-permissions")
    public ResponseEntity<Set<String>> grants(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID memberId) {
        return response(service.grants(actor(jwt), session(jwt), workspaceId, memberId));
    }

    @PutMapping("/{memberId}/field-permissions")
    public ResponseEntity<Set<String>> grants(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID memberId,
            @Valid @RequestBody Grants request) {
        return response(service.grants(actor(jwt), session(jwt), workspaceId, memberId, request));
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
