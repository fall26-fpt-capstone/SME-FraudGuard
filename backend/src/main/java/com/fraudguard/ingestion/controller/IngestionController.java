package com.fraudguard.ingestion.controller;

import com.fasterxml.jackson.core.*;
import com.fasterxml.jackson.databind.*;
import com.fraudguard.ingestion.dto.request.IngestionRequests.*;
import com.fraudguard.ingestion.dto.response.IngestionResponses.*;
import com.fraudguard.ingestion.service.IngestionService;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.*;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.util.*;

@RestController
@RequestMapping("/api/v1")
public class IngestionController {
    private final IngestionService service;
    private final Validator validator;
    private final ObjectMapper json =
            new ObjectMapper(
                            JsonFactory.builder()
                                    .enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION)
                                    .build())
                    .findAndRegisterModules()
                    .enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS)
                    .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS);

    public IngestionController(IngestionService service, Validator validator) {
        this.service = service;
        this.validator = validator;
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "ingestionApiKey")
    @io.swagger.v3.oas.annotations.Operation(
            summary = "Submit one transaction using a workspace-bound key",
            requestBody =
                    @io.swagger.v3.oas.annotations.parameters.RequestBody(
                            required = true,
                            content =
                                    @io.swagger.v3.oas.annotations.media.Content(
                                            mediaType = "application/json",
                                            schema =
                                                    @io.swagger.v3.oas.annotations.media.Schema(
                                                            implementation = Submit.class))))
    @PostMapping(
            value = {"/ingestion/transactions", "/ingestion/webhooks"},
            consumes = "application/json")
    public ResponseEntity<Receipt> submit(
            @RequestHeader(value = "X-API-Key", required = false) String key,
            HttpServletRequest http)
            throws IOException {
        service.authenticate(key);
        byte[] body = http.getInputStream().readNBytes(262145);
        if (body.length > 262144)
            throw new ResponseStatusException(
                    HttpStatus.PAYLOAD_TOO_LARGE, "Submission exceeds 256 KiB");
        Submit request;
        try {
            JsonNode envelope = json.readTree(body);
            if (envelope == null
                    || !envelope.isObject()
                    || !envelope.path("occurredAt").isTextual())
                throw new IllegalArgumentException("ISO timestamp text required");
            request = json.treeToValue(envelope, Submit.class);
        } catch (Exception e) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Invalid transaction submission");
        }
        if (request == null || !validator.validate(request).isEmpty())
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "Invalid transaction submission");
        return response(service.submit(key, request));
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "bearerAuth")
    @PostMapping("/workspaces/{workspaceId}/ingestion-keys")
    public ResponseEntity<IssuedKey> issue(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @Valid @RequestBody
                    com.fraudguard.ingestion.dto.request.IngestionRequests.Key request) {
        return ResponseEntity.status(201)
                .cacheControl(CacheControl.noStore())
                .body(service.issue(actor(jwt), session(jwt), workspaceId, request));
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "bearerAuth")
    @GetMapping("/workspaces/{workspaceId}/ingestion-keys")
    public ResponseEntity<List<com.fraudguard.ingestion.dto.response.IngestionResponses.Key>> keys(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID workspaceId) {
        return response(service.keys(actor(jwt), session(jwt), workspaceId));
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "bearerAuth")
    @PostMapping("/workspaces/{workspaceId}/ingestion-keys/{keyId}/revoke")
    public ResponseEntity<Void> revoke(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID workspaceId,
            @PathVariable UUID keyId) {
        service.revoke(actor(jwt), session(jwt), workspaceId, keyId);
        return ResponseEntity.noContent().build();
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "bearerAuth")
    @GetMapping("/transactions")
    public ResponseEntity<Transactions> list(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return response(service.list(actor(jwt), session(jwt), page, size));
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "bearerAuth")
    @GetMapping("/transactions/{id}")
    public ResponseEntity<Transaction> get(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return response(service.get(actor(jwt), session(jwt), id));
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "bearerAuth")
    @PostMapping("/transactions/{id}/reveal")
    public ResponseEntity<Map<String, Object>> reveal(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID id,
            @Valid @RequestBody Reveal request) {
        return response(service.reveal(actor(jwt), session(jwt), id, request));
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "bearerAuth")
    @PostMapping("/transactions/{id}/recover-ai")
    public ResponseEntity<Receipt> recover(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
        return response(service.recover(actor(jwt), session(jwt), id));
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "bearerAuth")
    @GetMapping("/cases/{caseId}/transactions/{id}")
    public ResponseEntity<Transaction> forCase(
            @AuthenticationPrincipal Jwt jwt, @PathVariable UUID caseId, @PathVariable UUID id) {
        return response(service.getForCase(actor(jwt), session(jwt), caseId, id));
    }

    @io.swagger.v3.oas.annotations.security.SecurityRequirement(name = "bearerAuth")
    @PostMapping("/cases/{caseId}/transactions/{id}/reveal")
    public ResponseEntity<Map<String, Object>> revealForCase(
            @AuthenticationPrincipal Jwt jwt,
            @PathVariable UUID caseId,
            @PathVariable UUID id,
            @Valid @RequestBody Reveal request) {
        return response(service.revealForCase(actor(jwt), session(jwt), caseId, id, request));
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
