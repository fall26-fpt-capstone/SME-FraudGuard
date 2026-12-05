package com.fraudguard.configuration.controller;

import com.fraudguard.configuration.dto.request.ConfigurationRequests.*;
import com.fraudguard.configuration.dto.response.ConfigurationResponses.*;
import com.fraudguard.configuration.service.ConfigurationService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}/configuration")
@SecurityRequirement(name="bearerAuth")
@Tag(name="Rule configuration",description="Staff-assisted configuration and temporary sample tests; no production ingestion or activation")
public class ConfigurationController {
    private final ConfigurationService service;
    public ConfigurationController(ConfigurationService service) { this.service=service; }
    @GetMapping("/draft")
    public ResponseEntity<Draft> get(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId) {
        return response(service.get(actor(jwt),session(jwt),workspaceId));
    }
    @PutMapping("/draft")
    public ResponseEntity<Draft> save(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,@Valid @RequestBody Save body) {
        return response(service.save(actor(jwt),session(jwt),workspaceId,body));
    }
    @PostMapping("/preview")
    public ResponseEntity<Preview> preview(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,@Valid @RequestBody Samples body) {
        return response(service.preview(actor(jwt),session(jwt),workspaceId,body));
    }
    @PostMapping("/tests")
    public ResponseEntity<Test> test(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,@Valid @RequestBody Samples body) {
        return response(service.test(actor(jwt),session(jwt),workspaceId,body));
    }
    @GetMapping("/tests/{testId}")
    public ResponseEntity<Receipt> receipt(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,@PathVariable UUID testId) {
        return response(service.receipt(actor(jwt),session(jwt),workspaceId,testId));
    }
    @GetMapping("/tests")
    public ResponseEntity<ReceiptPage> receipts(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,
            @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size) {
        return response(service.receipts(actor(jwt),session(jwt),workspaceId,page,size));
    }
    @PostMapping("/releases")
    public ResponseEntity<Release> publish(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,@Valid @RequestBody Publish body) {
        return response(service.publish(actor(jwt),session(jwt),workspaceId,body));
    }
    @GetMapping("/releases")
    public ResponseEntity<ReleasePage> releases(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,
            @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size) {
        return response(service.releases(actor(jwt),session(jwt),workspaceId,page,size));
    }
    @GetMapping("/releases/{releaseId}")
    public ResponseEntity<Release> release(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,@PathVariable UUID releaseId) {
        return response(service.release(actor(jwt),session(jwt),workspaceId,releaseId));
    }
    @PostMapping("/releases/{releaseId}/readiness")
    @Operation(summary="Record technical readiness evidence; does not approve handover or activate production")
    public ResponseEntity<Release> ready(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,
            @PathVariable UUID releaseId,@Valid @RequestBody Ready body) {
        return response(service.ready(actor(jwt),session(jwt),workspaceId,releaseId,body));
    }
    private UUID actor(Jwt jwt) { return UUID.fromString(jwt.getSubject()); }
    private UUID session(Jwt jwt) { return UUID.fromString(jwt.getId()); }
    private <T> ResponseEntity<T> response(T value) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value); }
}
