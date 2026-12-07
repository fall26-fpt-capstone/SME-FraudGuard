package com.fraudguard.auth.controller;

import com.fraudguard.auth.dto.request.PasswordRecoveryRequests.*;
import com.fraudguard.auth.service.PasswordRecoveryService;

import jakarta.validation.Valid;

import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/auth")
public class PasswordRecoveryController {
    private final PasswordRecoveryService service;

    public PasswordRecoveryController(PasswordRecoveryService service) {
        this.service = service;
    }

    @PostMapping("/forgot-password")
    public ResponseEntity<Map<String, String>> forgot(@Valid @RequestBody Forgot request) {
        service.request(request);
        return ResponseEntity.accepted()
                .cacheControl(CacheControl.noStore())
                .header("Referrer-Policy", "no-referrer")
                .body(
                        Map.of(
                                "message",
                                "If the account is eligible, a password-reset link will be sent to"
                                    + " its registered contact email."));
    }

    @PostMapping("/reset-password")
    public ResponseEntity<Void> reset(@Valid @RequestBody Reset request) {
        service.reset(request);
        return ResponseEntity.noContent()
                .cacheControl(CacheControl.noStore())
                .header("Referrer-Policy", "no-referrer")
                .build();
    }
}
