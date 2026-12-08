package com.fraudguard.investigation.controller;

import com.fraudguard.investigation.dto.request.CaseRequests;
import com.fraudguard.detection.dto.response.DetectionResponses.Alert;
import com.fraudguard.investigation.dto.response.CaseResponses.*;
import com.fraudguard.investigation.service.InvestigationService;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;

import jakarta.validation.Valid;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;

import java.util.*;

@RestController
@RequestMapping("/api/v1/cases")
@SecurityRequirement(name = "bearerAuth")
public class InvestigationController {
    private final InvestigationService service;

    public InvestigationController(InvestigationService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<Case> create(
            @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody CaseRequests.Create request) {
        return ResponseEntity.status(201)
                .cacheControl(CacheControl.noStore())
                .body(service.create(actor(jwt), session(jwt), request));
    }

    @GetMapping
    public ResponseEntity<Cases> list(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return response(service.list(actor(jwt), session(jwt), page, size));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Case> get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return response(service.get(actor(jwt), session(jwt), id));
    }

    @GetMapping("/{id}/investigators")
    public ResponseEntity<List<Investigator>> investigators(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return response(service.investigators(actor(jwt), session(jwt), id));
    }

    @GetMapping("/{id}/alerts")
    public ResponseEntity<List<Alert>> alerts(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return response(service.alerts(actor(jwt), session(jwt), id));
    }

    @PostMapping("/{id}/assignment")
    public ResponseEntity<Case> assign(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody CaseRequests.Assign request) {
        return response(service.assign(actor(jwt), session(jwt), id, request));
    }

    @PostMapping("/{id}/start")
    public ResponseEntity<Case> start(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody CaseRequests.Start request) {
        return response(service.start(actor(jwt), session(jwt), id, request));
    }

    @PostMapping("/{id}/notes")
    public ResponseEntity<Case> note(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody CaseRequests.Note request) {
        return response(service.note(actor(jwt), session(jwt), id, request));
    }

    @PostMapping(value = "/{id}/reports", consumes = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<Report> report(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody CaseRequests.Report request) {
        return response(service.submit(actor(jwt), session(jwt), id, request));
    }

    @PostMapping(value = "/{id}/reports", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Report> reportWithAttachment(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestPart("report") CaseRequests.Report request,
            @RequestPart("file") MultipartFile file) throws IOException {
        if (file.getSize() > 2097152)
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "Document exceeds 2 MiB");
        return response(service.submitWithAttachment(actor(jwt), session(jwt), id, request,
                file.getOriginalFilename(), file.getBytes()));
    }

    @GetMapping("/{id}/reports/{reportId}/attachment/content")
    public ResponseEntity<byte[]> reportAttachment(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id, @PathVariable UUID reportId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header("Content-Disposition", "attachment; filename=report-" + reportId)
                .header("X-Content-Type-Options", "nosniff")
                .body(service.reportAttachment(actor(jwt), session(jwt), id, reportId));
    }

    @GetMapping("/{id}/reports")
    public ResponseEntity<List<Report>> reports(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return response(service.reports(actor(jwt), session(jwt), id));
    }

    @PostMapping("/{id}/review")
    public ResponseEntity<Case> review(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody CaseRequests.Review request) {
        return response(service.review(actor(jwt), session(jwt), id, request));
    }

    @GetMapping("/{id}/history")
    public ResponseEntity<List<Event>> history(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return response(service.history(actor(jwt), session(jwt), id));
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
