package com.fraudguard.ingestion.controller;

import com.fraudguard.ingestion.dto.request.IngestionRequests.Csv;
import com.fraudguard.ingestion.dto.response.ImportResponse;
import com.fraudguard.ingestion.service.ImportService;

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
@RequestMapping("/api/v1/imports")
@SecurityRequirement(name = "bearerAuth")
public class ImportController {
    private final ImportService service;

    public ImportController(ImportService service) {
        this.service = service;
    }

    @PostMapping("/csv")
    public ResponseEntity<ImportResponse> csv(
            @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Csv request) {
        return response(service.csv(actor(jwt), session(jwt), request));
    }

    @PostMapping(value = "/excel", consumes = "multipart/form-data")
    public ResponseEntity<ImportResponse> excel(
            @AuthenticationPrincipal Jwt jwt,
            @RequestPart MultipartFile file,
            @RequestParam String idColumn,
            @RequestParam String timeColumn)
            throws IOException {
        if (file.getSize() > 1048576)
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "File exceeds 1 MiB");
        return response(
                service.excel(actor(jwt), session(jwt), file.getBytes(), idColumn, timeColumn));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ImportResponse> get(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return response(service.get(actor(jwt), session(jwt), id));
    }

    @GetMapping
    public ResponseEntity<List<ImportResponse>> list(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return response(service.list(actor(jwt), session(jwt), page, size));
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
