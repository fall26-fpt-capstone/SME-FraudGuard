package com.fraudguard.workspace.controller;

import com.fraudguard.workspace.dto.request.*;
import com.fraudguard.workspace.dto.response.*;
import com.fraudguard.workspace.service.ConsultationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.net.URI;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/consultation-requests")
@Tag(name = "Consultation requests", description = "Public contact intake and Platform Admin follow-up; no account provisioning")
public class ConsultationController {
    private final ConsultationService service;

    public ConsultationController(ConsultationService service) { this.service = service; }

    @PostMapping
    @Operation(summary = "Submit a consultation request without authentication")
    public ResponseEntity<ConsultationReceipt> create(@Valid @RequestBody CreateConsultationRequest request) {
        var receipt = service.create(request);
        return ResponseEntity.created(URI.create("/api/v1/consultation-requests/" + receipt.id()))
                .cacheControl(CacheControl.noStore()).body(receipt);
    }

    @GetMapping
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "List consultation requests (Platform Admin only)")
    public ResponseEntity<ConsultationPage> list(@AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "ALL") String status, @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.list(actor(jwt), session(jwt), status, page, size));
    }

    @GetMapping("/{id}")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Read a consultation request (Platform Admin only)")
    public ResponseEntity<ConsultationResponse> get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.get(actor(jwt), session(jwt), id));
    }

    @PostMapping("/{id}/consulted")
    @SecurityRequirement(name = "bearerAuth")
    @Operation(summary = "Mark as consulted using the current version (Platform Admin only)")
    public ResponseEntity<ConsultationResponse> markConsulted(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id,
            @Valid @RequestBody MarkConsultedRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(service.markConsulted(actor(jwt), session(jwt), id, request));
    }

    private UUID actor(Jwt jwt) { return UUID.fromString(jwt.getSubject()); }
    private UUID session(Jwt jwt) { return UUID.fromString(jwt.getId()); }
}
