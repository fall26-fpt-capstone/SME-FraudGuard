package com.fraudguard.audit.controller;

import com.fraudguard.audit.dto.response.AuditResponses.Events;
import com.fraudguard.audit.service.AuditService;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/audit-events")
@SecurityRequirement(name = "bearerAuth")
public class AuditController {
    private final AuditService service;

    public AuditController(AuditService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<Events> list(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        service.list(
                                UUID.fromString(jwt.getSubject()),
                                UUID.fromString(jwt.getId()),
                                page,
                                size));
    }
}
