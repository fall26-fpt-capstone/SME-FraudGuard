package com.fraudguard;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.integration.storage.service.*;
import com.fraudguard.integration.storage.service.impl.AesPayloadProtector;
import com.fraudguard.workspace.entity.*;
import com.fraudguard.workspace.repository.*;
import com.fraudguard.workspace.service.WorkspaceService;
import com.fraudguard.workspace.service.impl.OnboardingDocumentServiceImpl;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.time.*;
import java.util.*;

@ExtendWith(MockitoExtension.class)
class OnboardingFileStorageTest {
    @Mock WorkspaceService access;
    @Mock WorkspaceRepository workspaces;
    @Mock OnboardingDocumentRepository documents;
    @Mock ProtectedFileStorage files;
    @Mock AuditService audit;
    @Spy ObjectMapper json = new ObjectMapper();
    @Spy Clock clock = Clock.systemUTC();
    @Spy AesPayloadProtector protector = new AesPayloadProtector(
            "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=");
    @InjectMocks OnboardingDocumentServiceImpl service;
    final UUID actor = UUID.randomUUID(), session = UUID.randomUUID(), workspace = UUID.randomUUID();

    @Test
    void uploadsProtectedReferenceWithoutChangingMetadataOrExposingProviderDetails() {
        when(workspaces.findForUpdate(workspace)).thenReturn(Optional.of(mock(Workspace.class)));
        when(documents.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0));
        when(files.store(anyString(), any())).thenReturn("cloudinary:synthetic:asset");
        var result = service.upload(actor, session, workspace, "policy.txt", new byte[] {1, 2, 3});
        assertThat(result.fileName()).isEqualTo("policy.txt");
        var saved = ArgumentCaptor.forClass(OnboardingDocument.class);
        verify(documents).saveAndFlush(saved.capture());
        assertThat(saved.getValue().getProtectedDocument()).doesNotContain("policy.txt", "cloudinary");
        when(documents.findByIdAndWorkspaceId(result.id(), workspace)).thenReturn(Optional.of(saved.getValue()));
        when(files.read(workspace + ":document:" + result.id(), "cloudinary:synthetic:asset"))
                .thenReturn(new byte[] {1, 2, 3});
        assertThat(service.download(actor, session, workspace, result.id())).containsExactly(1, 2, 3);
    }

    @Test
    void legacyInlineDocumentsRemainDownloadableWithoutCloudinary() throws Exception {
        UUID id = UUID.randomUUID();
        String envelope = json.writeValueAsString(Map.of("name", "old.txt", "content", "AQID"));
        var document = new OnboardingDocument(id, workspace, actor, 3,
                protector.encrypt(workspace + ":document:" + id, envelope), Instant.now());
        when(documents.findByIdAndWorkspaceId(id, workspace)).thenReturn(Optional.of(document));
        assertThat(service.download(actor, session, workspace, id)).containsExactly(1, 2, 3);
        verifyNoInteractions(files);
    }

    @Test
    void deniedAccessAndForeignDocumentsNeverReadStorage() {
        UUID id = UUID.randomUUID();
        when(documents.findByIdAndWorkspaceId(id, workspace)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> service.download(actor, session, workspace, id))
                .isInstanceOf(ResponseStatusException.class);
        doThrow(new ResponseStatusException(HttpStatus.FORBIDDEN)).when(access)
                .requireConfigurationAccess(actor, session, workspace, false);
        assertThatThrownBy(() -> service.upload(actor, session, workspace, "policy.txt", new byte[] {1}))
                .isInstanceOf(ResponseStatusException.class);
        verifyNoInteractions(files);
    }

    @Test
    void failedProviderUploadDoesNotSaveADocumentOrAuditSuccess() {
        when(workspaces.findForUpdate(workspace)).thenReturn(Optional.of(mock(Workspace.class)));
        when(files.store(anyString(), any())).thenThrow(new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE));
        assertThatThrownBy(() -> service.upload(actor, session, workspace, "policy.txt", new byte[] {1}))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        error -> assertThat(error.getStatusCode().value()).isEqualTo(503));
        verifyNoInteractions(documents, audit);
    }
}
