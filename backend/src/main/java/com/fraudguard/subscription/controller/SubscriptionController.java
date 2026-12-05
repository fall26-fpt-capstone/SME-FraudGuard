package com.fraudguard.subscription.controller;

import com.fraudguard.subscription.dto.request.SubscriptionRequests;
import com.fraudguard.subscription.dto.response.*;
import com.fraudguard.subscription.dto.response.SubscriptionResponses.*;
import com.fraudguard.subscription.service.SubscriptionService;
import com.fraudguard.workspace.dto.request.HandoverRequests.Activate;
import com.fraudguard.workspace.dto.response.HandoverStatus;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController @RequestMapping("/api/v1") @SecurityRequirement(name="bearerAuth")
@Tag(name="Subscription and payments")
public class SubscriptionController {
    private final SubscriptionService service;
    public SubscriptionController(SubscriptionService service) { this.service=service; }
    @GetMapping("/workspaces/{workspaceId}/initial-plan")
    public ResponseEntity<Allocation> allocation(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId) {
        return response(service.allocation(actor(jwt),session(jwt),workspaceId));
    }
    @PutMapping("/workspaces/{workspaceId}/initial-plan")
    public ResponseEntity<Allocation> allocate(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,@Valid @RequestBody SubscriptionRequests.Allocate request) {
        return response(service.allocate(actor(jwt),session(jwt),workspaceId,request));
    }
    @PostMapping("/workspaces/{workspaceId}/activation")
    public ResponseEntity<HandoverStatus> activate(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,@Valid @RequestBody Activate request) {
        return response(service.activate(actor(jwt),session(jwt),workspaceId,request));
    }
    @GetMapping("/subscription/offers")
    public ResponseEntity<PlanOfferPage> offers(@AuthenticationPrincipal Jwt jwt,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size) {
        return response(service.offers(actor(jwt),session(jwt),page,size));
    }
    @GetMapping("/subscription/current")
    public ResponseEntity<Current> current(@AuthenticationPrincipal Jwt jwt) { return response(service.current(actor(jwt),session(jwt))); }
    @PostMapping("/subscription/purchases")
    public ResponseEntity<Purchase> create(@AuthenticationPrincipal Jwt jwt,@Valid @RequestBody SubscriptionRequests.Purchase request,HttpServletRequest http) {
        return response(service.purchase(actor(jwt),session(jwt),request,http.getRemoteAddr()));
    }
    @GetMapping("/subscription/purchases")
    public ResponseEntity<Purchases> list(@AuthenticationPrincipal Jwt jwt,@RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size) {
        return response(service.purchases(actor(jwt),session(jwt),page,size));
    }
    @GetMapping("/subscription/purchases/{purchaseId}")
    public ResponseEntity<Purchase> get(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID purchaseId) {
        return response(service.purchase(actor(jwt),session(jwt),purchaseId));
    }
    @PostMapping("/subscription/purchases/{purchaseId}/reconcile")
    public ResponseEntity<Purchase> reconcile(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID purchaseId,HttpServletRequest http) {
        return response(service.reconcile(actor(jwt),session(jwt),purchaseId,http.getLocalAddr()));
    }
    private UUID actor(Jwt jwt) { return UUID.fromString(jwt.getSubject()); }
    private UUID session(Jwt jwt) { return UUID.fromString(jwt.getId()); }
    private <T> ResponseEntity<T> response(T value) { return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(value); }
}
