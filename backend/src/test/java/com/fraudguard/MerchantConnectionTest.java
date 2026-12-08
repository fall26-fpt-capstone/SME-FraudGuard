package com.fraudguard;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.mockito.ArgumentMatchers.*;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.ingestion.dto.request.MerchantConnectionRequests.*;
import com.fraudguard.ingestion.entity.MerchantConnection;
import com.fraudguard.ingestion.repository.MerchantConnectionRepository;
import com.fraudguard.ingestion.service.impl.MerchantConnectionServiceImpl;
import com.fraudguard.integration.storage.service.impl.AesPayloadProtector;
import com.fraudguard.workspace.service.WorkspaceService;
import org.junit.jupiter.api.*;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.web.server.ResponseStatusException;
import java.time.*;
import java.util.*;

class MerchantConnectionTest {
    final WorkspaceService access=mock(WorkspaceService.class);
    final MerchantConnectionRepository connections=mock(MerchantConnectionRepository.class);
    final AuditService audit=mock(AuditService.class);
    final AesPayloadProtector protector=new AesPayloadProtector("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=");
    final UUID actor=UUID.randomUUID(),session=UUID.randomUUID(),workspace=UUID.randomUUID();
    MerchantConnectionServiceImpl service(String profile,String origin) {
        var env=new MockEnvironment(); env.setActiveProfiles(profile);
        return new MerchantConnectionServiceImpl(access,connections,protector,audit,Clock.systemUTC(),env,origin);
    }
    @Test void generatesAnEncryptedOneTimeSecretAndCanonicalShopUrl() {
        when(connections.saveAndFlush(any())).thenAnswer(i->i.getArgument(0));
        var service=service("test","http://localhost:8080");
        var issued=service.create(actor,session,workspace,new Create("Shop","https://SHOP.example:443"));
        assertThat(issued.secret()).hasSize(43);
        assertThat(issued.connection().sourceUrl()).isEqualTo("https://shop.example/");
        assertThat(issued.connection().state()).isEqualTo("AWAITING_SETUP");
        var capture=org.mockito.ArgumentCaptor.forClass(MerchantConnection.class);
        verify(connections).saveAndFlush(capture.capture());
        assertThat(capture.getValue().getProtectedSecret()).doesNotContain(issued.secret());
        assertThat(protector.decrypt(workspace+":merchant-connection:"+issued.connection().id(),capture.getValue().getProtectedSecret()))
                .isEqualTo(issued.secret());
        verify(access).requireConfigurationAccess(actor,session,workspace,true);
    }
    @Test void productionRejectsLocalHttpAndCredentialsAndRequiresPublicHttpsOrigin() {
        assertThatThrownBy(()->service("production","http://localhost:8080")).isInstanceOf(IllegalArgumentException.class);
        var service=service("production","https://api.example");
        for(String url:List.of("http://localhost:8088/","https://user:password@shop.example/","https://shop.example/?token=x", "https://shop.example/#fragment"))
            assertThatThrownBy(()->service.create(actor,session,workspace,new Create("Shop",url)))
                    .isInstanceOf(ResponseStatusException.class);
        verifyNoInteractions(connections);
    }
    @Test void editsRequireWorkspaceOwnershipAndCurrentVersionAndRotationResetsVerification() {
        UUID id=UUID.randomUUID();
        var c=new MerchantConnection(id,workspace,actor,"Shop","https://shop.example/","old",Instant.now());
        c.received(Instant.now(),"PROCESSED");
        when(connections.findForUpdate(id)).thenReturn(Optional.of(c));
        var service=service("test","http://localhost:8080");
        assertThatThrownBy(()->service.rotate(actor,session,UUID.randomUUID(),id,new Rotate(0L)))
                .isInstanceOf(ResponseStatusException.class);
        var issued=service.rotate(actor,session,workspace,id,new Rotate(0L));
        assertThat(issued.connection().state()).isEqualTo("AWAITING_SETUP");
        assertThat(issued.connection().version()).isEqualTo(1);
        assertThatThrownBy(()->service.status(actor,session,workspace,id,new Status(0L,false)))
                .isInstanceOf(ResponseStatusException.class);
        assertThat(service.status(actor,session,workspace,id,new Status(1L,false)).state()).isEqualTo("DISABLED");
        assertThat(service.status(actor,session,workspace,id,new Status(2L,false)).version()).isEqualTo(2);
    }
}
