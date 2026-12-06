package com.fraudguard.detection.controller;

import com.fraudguard.detection.dto.request.AlertReviewRequest;
import com.fraudguard.detection.dto.response.DetectionResponses.*;
import com.fraudguard.detection.service.DetectionService;

import io.swagger.v3.oas.annotations.security.SecurityRequirement;

import jakarta.validation.Valid;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/alerts")
@SecurityRequirement(name = "bearerAuth")
public class DetectionController {
    private final DetectionService service;

    public DetectionController(DetectionService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<Alerts> list(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return response(service.alerts(actor(jwt), session(jwt), page, size));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Alert> get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return response(service.alert(actor(jwt), session(jwt), id));
    }

    @PutMapping("/{id}/review")
    public ResponseEntity<Alert> review(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody
                    AlertReviewRequest request) {
        return response(service.review(actor(jwt), session(jwt), id, request));
    }

    @GetMapping("/{id}/review-history")
    public ResponseEntity<ReviewHistory> history(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return response(service.reviewHistory(actor(jwt), session(jwt), id, page, size));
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
