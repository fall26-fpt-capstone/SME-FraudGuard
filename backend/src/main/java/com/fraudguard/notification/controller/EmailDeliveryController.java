package com.fraudguard.notification.controller;

import com.fraudguard.notification.dto.request.RetryEmailRequest;
import com.fraudguard.notification.dto.response.EmailDeliveryResponse;
import com.fraudguard.notification.service.EmailDeliveryService;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

@RestController
@RequestMapping("/api/v1/notifications/{id}/email")
@io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "bearerAuth")
public class EmailDeliveryController {
    private final EmailDeliveryService service;

    public EmailDeliveryController(EmailDeliveryService service) {
        this.service = service;
    }

    @GetMapping
    public ResponseEntity<EmailDeliveryResponse> status(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return response(
                service.status(
                        UUID.fromString(jwt.getSubject()), UUID.fromString(jwt.getId()), id));
    }

    @PostMapping("/retry")
    public ResponseEntity<EmailDeliveryResponse> retry(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @jakarta.validation.Valid @RequestBody RetryEmailRequest request) {
        return response(
                service.retry(
                        UUID.fromString(jwt.getSubject()),
                        UUID.fromString(jwt.getId()),
                        id,
                        request.version()));
    }

    private <T> ResponseEntity<T> response(T item) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(item);
    }
}
