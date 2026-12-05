package com.fraudguard.workspace.controller;

import com.fraudguard.workspace.dto.request.HandoverRequests.*;
import com.fraudguard.workspace.dto.response.HandoverStatus;
import com.fraudguard.workspace.service.HandoverService;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController @RequestMapping("/api/v1/workspaces/{workspaceId}/handover")
@SecurityRequirement(name="bearerAuth") @Tag(name="Enterprise handover")
public class HandoverController {
    private final HandoverService service;
    public HandoverController(HandoverService service) { this.service=service; }
    @GetMapping public ResponseEntity<HandoverStatus> status(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId) {
        return response(service.status(actor(jwt),session(jwt),workspaceId));
    }
    @PostMapping("/review") public ResponseEntity<HandoverStatus> review(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,@Valid @RequestBody Review request) {
        return response(service.review(actor(jwt),session(jwt),workspaceId,request));
    }
    @PostMapping("/changes") public ResponseEntity<HandoverStatus> changes(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,@Valid @RequestBody Change request) {
        return response(service.requestChanges(actor(jwt),session(jwt),workspaceId,request));
    }
    private UUID actor(Jwt jwt) { return UUID.fromString(jwt.getSubject()); }
    private UUID session(Jwt jwt) { return UUID.fromString(jwt.getId()); }
    private ResponseEntity<HandoverStatus> response(HandoverStatus value) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value); }
}
