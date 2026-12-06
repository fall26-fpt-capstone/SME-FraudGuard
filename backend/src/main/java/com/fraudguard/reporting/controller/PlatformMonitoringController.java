package com.fraudguard.reporting.controller;

import com.fraudguard.reporting.dto.response.PlatformOperations;
import com.fraudguard.reporting.service.PlatformMonitoringService;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/platform/operations")
@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "bearerAuth")
public class PlatformMonitoringController {
    private final PlatformMonitoringService service;

    public PlatformMonitoringController(PlatformMonitoringService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<PlatformOperations> operations(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam Instant from,
            @RequestParam Instant to) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        service.operations(
                                UUID.fromString(jwt.getSubject()),
                                UUID.fromString(jwt.getId()),
                                from,
                                to));
    }
}
