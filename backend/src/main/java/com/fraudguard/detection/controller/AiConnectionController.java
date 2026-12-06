package com.fraudguard.detection.controller;

import com.fraudguard.detection.dto.request.AiConnectionRequest;
import com.fraudguard.detection.dto.response.AiConnectionResponse;
import com.fraudguard.detection.service.AiConnectionService;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/platform/ai-connection")
@SecurityRequirement(name = "bearerAuth")
public class AiConnectionController {
    private final AiConnectionService service;
    public AiConnectionController(AiConnectionService service) { this.service = service; }

    @GetMapping
    public ResponseEntity<AiConnectionResponse> get(@AuthenticationPrincipal Jwt jwt) {
        return response(service.get(UUID.fromString(jwt.getSubject()), UUID.fromString(jwt.getId())));
    }

    @PutMapping
    public ResponseEntity<AiConnectionResponse> update(@AuthenticationPrincipal Jwt jwt,
            @Valid @RequestBody AiConnectionRequest request) {
        return response(service.update(UUID.fromString(jwt.getSubject()), UUID.fromString(jwt.getId()), request));
    }

    private ResponseEntity<AiConnectionResponse> response(AiConnectionResponse body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
