package com.fraudguard.ingestion.controller;
import com.fraudguard.ingestion.dto.request.MerchantConnectionRequests.*;
import com.fraudguard.ingestion.dto.response.MerchantConnectionResponses.*;
import com.fraudguard.ingestion.service.MerchantConnectionService;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.*;

@RestController
@RequestMapping("/api/v1/workspaces/{workspaceId}/woocommerce-connections")
@SecurityRequirement(name="bearerAuth")
public class MerchantConnectionController {
    private final MerchantConnectionService service;
    public MerchantConnectionController(MerchantConnectionService service){this.service=service;}
    @GetMapping public ResponseEntity<List<Connection>> list(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,
            @RequestParam(defaultValue="0") int page,@RequestParam(defaultValue="20") int size){
        return response(200,service.list(actor(jwt),session(jwt),workspaceId,page,size));
    }
    @GetMapping("/{id}") public ResponseEntity<Connection> get(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,@PathVariable UUID id){
        return response(200,service.get(actor(jwt),session(jwt),workspaceId,id));
    }
    @PostMapping public ResponseEntity<Issued> create(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,@Valid @RequestBody Create request){
        return response(201,service.create(actor(jwt),session(jwt),workspaceId,request));
    }
    @PostMapping("/{id}/status") public ResponseEntity<Connection> status(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,
            @PathVariable UUID id,@Valid @RequestBody Status request){
        return response(200,service.status(actor(jwt),session(jwt),workspaceId,id,request));
    }
    @PostMapping("/{id}/rotate-secret") public ResponseEntity<Issued> rotate(@AuthenticationPrincipal Jwt jwt,@PathVariable UUID workspaceId,
            @PathVariable UUID id,@Valid @RequestBody Rotate request){
        return response(200,service.rotate(actor(jwt),session(jwt),workspaceId,id,request));
    }
    private UUID actor(Jwt jwt){return UUID.fromString(jwt.getSubject());}
    private UUID session(Jwt jwt){return UUID.fromString(jwt.getId());}
    private <T> ResponseEntity<T> response(int status,T body){return ResponseEntity.status(status).cacheControl(CacheControl.noStore()).body(body);}
}
