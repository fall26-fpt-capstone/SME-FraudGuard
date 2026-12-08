package com.fraudguard.reporting.controller;

import com.fraudguard.reporting.dto.response.PlatformDashboard;
import com.fraudguard.reporting.dto.response.PlatformDashboard.Granularity;
import com.fraudguard.reporting.service.PlatformDashboardService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/platform/dashboard")
@SecurityRequirement(name = "bearerAuth")
@Tag(name = "Platform dashboard")
public class PlatformDashboardController {
    private final PlatformDashboardService service;

    public PlatformDashboardController(PlatformDashboardService service) {
        this.service = service;
    }

    @GetMapping
    @Operation(summary = "Platform Admin business dashboard",
            description = "Revenue in [from,to), Vietnam calendar dates; enterprise and plan counts are current snapshots.")
    public ResponseEntity<PlatformDashboard> dashboard(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "DAY") Granularity granularity,
            @RequestParam(defaultValue = "VND") String currency) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.dashboard(
                UUID.fromString(jwt.getSubject()), UUID.fromString(jwt.getId()), from, to, granularity, currency));
    }
}
