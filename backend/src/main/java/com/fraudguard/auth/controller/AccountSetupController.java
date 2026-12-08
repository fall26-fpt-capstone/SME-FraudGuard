package com.fraudguard.auth.controller;

import com.fraudguard.auth.dto.request.AccountSetupRequest;
import com.fraudguard.auth.dto.response.AccountSetupResponse;
import com.fraudguard.auth.service.AccountProvisioningService;

import jakarta.validation.Valid;

import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/auth/setup")
public class AccountSetupController {
    private final AccountProvisioningService service;

    public AccountSetupController(AccountProvisioningService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<AccountSetupResponse> setup(@Valid @RequestBody AccountSetupRequest request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.completeSetup(request));
    }
}
