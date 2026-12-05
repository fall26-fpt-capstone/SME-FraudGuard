package com.fraudguard.reporting.controller;

import com.fraudguard.reporting.dto.response.OverviewResponse;
import com.fraudguard.reporting.service.ReportingService;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/reporting")
@SecurityRequirement(name = "bearerAuth")
public class ReportingController {
    private final ReportingService service;

    public ReportingController(ReportingService service) {
        this.service = service;
    }

    @GetMapping("/overview")
    public ResponseEntity<OverviewResponse> overview(@AuthenticationPrincipal Jwt jwt) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(service.overview(actor(jwt), session(jwt)));
    }

    @GetMapping("/cases/{caseId}/export.csv")
    public ResponseEntity<byte[]> export(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID caseId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
                .header("Content-Disposition", "attachment; filename=case-" + caseId + ".csv")
                .body(service.exportCase(actor(jwt), session(jwt), caseId));
    }

    private UUID actor(Jwt jwt) {
        return UUID.fromString(jwt.getSubject());
    }

    private UUID session(Jwt jwt) {
        return UUID.fromString(jwt.getId());
    }
}
