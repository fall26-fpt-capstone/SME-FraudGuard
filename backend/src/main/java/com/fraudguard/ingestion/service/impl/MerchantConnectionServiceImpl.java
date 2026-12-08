package com.fraudguard.ingestion.service.impl;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.ingestion.dto.request.MerchantConnectionRequests.*;
import com.fraudguard.ingestion.dto.response.MerchantConnectionResponses.*;
import com.fraudguard.ingestion.entity.MerchantConnection;
import com.fraudguard.ingestion.repository.MerchantConnectionRepository;
import com.fraudguard.ingestion.service.MerchantConnectionService;
import com.fraudguard.integration.storage.service.PayloadProtector;
import com.fraudguard.workspace.service.WorkspaceService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.net.URI;
import java.security.SecureRandom;
import java.time.Clock;
import java.util.*;

@Service
@Transactional
public class MerchantConnectionServiceImpl implements MerchantConnectionService {
    private final WorkspaceService access;
    private final MerchantConnectionRepository connections;
    private final PayloadProtector protector;
    private final AuditService audit;
    private final Clock clock;
    private final String publicBase;
    private final boolean local;
    public MerchantConnectionServiceImpl(WorkspaceService access,MerchantConnectionRepository connections,
            PayloadProtector protector,AuditService audit,Clock clock,Environment environment,
            @Value("${ingestion.public-base-url:http://localhost:8080}") String publicBase) {
        this.access=access; this.connections=connections; this.protector=protector; this.audit=audit; this.clock=clock;
        local=environment.acceptsProfiles(Profiles.of("local","test"))
                && !environment.acceptsProfiles(Profiles.of("prod","production"));
        try {
            URI origin=URI.create(publicBase);
            if (!valid(origin) || !(origin.getRawPath().isEmpty() || origin.getRawPath().equals("/")))
                throw new IllegalArgumentException();
            this.publicBase=publicBase.replaceAll("/$", "");
        } catch (Exception invalid) { throw new IllegalArgumentException("Configure INGESTION_PUBLIC_BASE_URL as a public HTTPS origin (local HTTP only in local/test)"); }
    }
    public List<Connection> list(UUID actor,UUID session,UUID workspace,int page,int size) {
        access.requireConfigurationAccess(actor,session,workspace,false);
        if(page<0 || size<1 || size>100 || (long)page*size>Integer.MAX_VALUE) throw bad("Invalid pagination");
        return connections.findByWorkspaceIdOrderByCreatedAtDescIdDesc(workspace,PageRequest.of(page,size))
                .stream().map(this::view).toList();
    }
    public Connection get(UUID actor,UUID session,UUID workspace,UUID id) {
        access.requireConfigurationAccess(actor,session,workspace,false);
        return view(connections.findByIdAndWorkspaceId(id,workspace).orElseThrow(this::missing));
    }
    public Issued create(UUID actor,UUID session,UUID workspace,Create request) {
        access.requireConfigurationAccess(actor,session,workspace,true);
        String source=source(request.sourceUrl());
        if(connections.existsByWorkspaceIdAndSourceUrl(workspace,source))
            throw conflict("This shop already has a connection; reuse or rotate its secret");
        UUID id=UUID.randomUUID();
        String secret=secret();
        var connection=connections.saveAndFlush(new MerchantConnection(id,workspace,actor,request.label().strip(),
                source,protector.encrypt(context(workspace,id),secret),clock.instant()));
        audit.record(workspace,actor,"MERCHANT_CONNECTION_CREATED",id);
        return new Issued(view(connection),secret);
    }
    public Connection status(UUID actor,UUID session,UUID workspace,UUID id,Status request) {
        var c=edit(actor,session,workspace,id,request.version());
        if(c.isEnabled()!=request.enabled()) {
            c.changeEnabled(request.enabled(),clock.instant());
            connections.saveAndFlush(c);
            audit.record(workspace,actor,request.enabled()?"MERCHANT_CONNECTION_ENABLED":"MERCHANT_CONNECTION_DISABLED",id);
        }
        return view(c);
    }
    public Issued rotate(UUID actor,UUID session,UUID workspace,UUID id,Rotate request) {
        var c=edit(actor,session,workspace,id,request.version());
        String secret=secret();
        c.rotate(protector.encrypt(context(workspace,id),secret),clock.instant());
        connections.saveAndFlush(c);
        audit.record(workspace,actor,"MERCHANT_SECRET_ROTATED",id);
        return new Issued(view(c),secret);
    }
    private MerchantConnection edit(UUID actor,UUID session,UUID workspace,UUID id,long version) {
        access.requireConfigurationAccess(actor,session,workspace,true);
        var c=connections.findForUpdate(id).filter(value->value.getWorkspaceId().equals(workspace)).orElseThrow(this::missing);
        access.requireConfigurationAccess(actor,session,workspace,true);
        if(c.getRevision()!=version) throw conflict("Connection changed; reload");
        return c;
    }
    private Connection view(MerchantConnection c) {
        String state=!c.isEnabled()?"DISABLED":c.getVerifiedAt()!=null?"VERIFIED":c.getLastPingAt()!=null?"REACHABLE_UNVERIFIED":"AWAITING_SETUP";
        return new Connection(c.getId(),c.getWorkspaceId(),c.getLabel(),c.getSourceUrl(),
                publicBase+"/api/v1/ingestion/woocommerce/"+c.getId(),c.getRevision(),c.isEnabled(),state,c.getCreatedBy(),
                c.getCreatedAt(),c.getUpdatedAt(),c.getLastPingAt(),c.getVerifiedAt(),c.getLastReceivedAt(),c.getLastOutcome());
    }
    private String source(String text) {
        try {
            URI uri=URI.create(text.strip());
            if(!valid(uri) || !uri.normalize().equals(uri)) throw new IllegalArgumentException();
            String path=uri.getRawPath();
            if(!path.endsWith("/")) path+="/";
            String port=uri.getPort()<0 || (uri.getScheme().equalsIgnoreCase("https") && uri.getPort()==443)
                    || (uri.getScheme().equalsIgnoreCase("http") && uri.getPort()==80)?"":":"+uri.getPort();
            return uri.getScheme().toLowerCase(Locale.ROOT)+"://"+uri.getHost().toLowerCase(Locale.ROOT)+port+path;
        } catch(Exception invalid) { throw bad("Provide the shop HTTPS URL without credentials, query or fragment (local HTTP only in local/test)"); }
    }
    private boolean valid(URI uri) {
        if(uri.getHost()==null || uri.getRawUserInfo()!=null || uri.getRawQuery()!=null || uri.getRawFragment()!=null
                || uri.getPort()>65535 || uri.getPort()==0) return false;
        if("https".equalsIgnoreCase(uri.getScheme())) return true;
        return local && "http".equalsIgnoreCase(uri.getScheme())
                && Set.of("localhost","127.0.0.1","[::1]","host.docker.internal").contains(uri.getHost().toLowerCase(Locale.ROOT));
    }
    private String secret() { byte[] bytes=new byte[32]; new SecureRandom().nextBytes(bytes); return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes); }
    private String context(UUID workspace,UUID id){return workspace+":merchant-connection:"+id;}
    private ResponseStatusException missing(){return new ResponseStatusException(HttpStatus.NOT_FOUND,"Merchant connection not found");}
    private ResponseStatusException bad(String reason){return new ResponseStatusException(HttpStatus.BAD_REQUEST,reason);}
    private ResponseStatusException conflict(String reason){return new ResponseStatusException(HttpStatus.CONFLICT,reason);}
}
