package com.fraudguard;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.fraudguard.auth.dto.response.*;
import com.fraudguard.auth.service.*;
import com.fraudguard.detection.dto.response.DetectionResponses.Alert;
import com.fraudguard.detection.service.DetectionService;
import com.fraudguard.investigation.entity.*;
import com.fraudguard.investigation.repository.*;
import com.fraudguard.investigation.service.impl.InvestigationServiceImpl;
import com.fraudguard.investigation.dto.request.CaseRequests;
import com.fraudguard.integration.storage.service.*;
import com.fraudguard.workspace.service.HandoverService;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.notification.service.NotificationService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.test.util.ReflectionTestUtils;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;
import java.time.Instant;
import java.time.Clock;
import java.util.*;

@ExtendWith(MockitoExtension.class)
class InvestigationLookupTest {
    @Mock AuthService auth;
    @Mock AccountProvisioningService accounts;
    @Mock InvestigationCaseRepository cases;
    @Mock CaseAlertRepository links;
    @Mock DetectionService detection;
    @Mock ProtectedFileStorage files;
    @Mock PayloadProtector protector;
    @Mock InvestigationReportRepository reports;
    @Mock InvestigationEventRepository history;
    @Mock HandoverService handover;
    @Mock AuditService audit;
    @Mock NotificationService notifications;
    @Mock Clock clock;
    @Spy ObjectMapper json = new ObjectMapper().findAndRegisterModules();
    @InjectMocks InvestigationServiceImpl service;

    final UUID actor = UUID.randomUUID(), session = UUID.randomUUID();
    final UUID workspace = UUID.randomUUID(), caseId = UUID.randomUUID();
    InvestigationCase caseRecord;

    @BeforeEach
    void prepare() {
        caseRecord = new InvestigationCase(caseId, workspace, actor, "encrypted", Instant.now());
    }

    void session(Role role, boolean passwordChange) {
        when(auth.resolveSession(actor, session)).thenReturn(new SessionResponse(
                actor, "synthetic", role, workspace, "synthetic", passwordChange, "Synthetic"));
    }

    PersonnelResponse personnel(Role role, boolean enabled, boolean pending, Instant deleted) {
        return new PersonnelResponse(UUID.randomUUID(), workspace, "private-login", "Display name",
                "private@example.test", role, enabled, pending, "NOT_REQUIRED", null, 0, deleted);
    }

    @Test
    void listsOnlyAssignableInvestigatorsUsingTheSessionWorkspace() {
        session(Role.OPERATOR, false);
        when(cases.findByIdAndWorkspaceId(caseId, workspace)).thenReturn(Optional.of(caseRecord));
        var eligible = personnel(Role.INVESTIGATOR, true, false, null);
        when(accounts.list(workspace)).thenReturn(List.of(eligible,
                personnel(Role.OPERATOR, true, false, null),
                personnel(Role.INVESTIGATOR, false, false, null),
                personnel(Role.INVESTIGATOR, true, true, null),
                personnel(Role.INVESTIGATOR, false, false, Instant.now())));

        assertThat(service.investigators(actor, session, caseId))
                .singleElement().satisfies(candidate -> {
                    assertThat(candidate.id()).isEqualTo(eligible.id());
                    assertThat(candidate.displayName()).isEqualTo("Display name");
                });
        verify(accounts).list(workspace);
    }

    @Test
    void candidatesRequireOperatorAndAVisibleCase() {
        for (Role role : List.of(Role.INVESTIGATOR, Role.SME_ADMIN, Role.PLATFORM_ADMIN)) {
            session(role, false);
            assertStatus(403, () -> service.investigators(actor, session, caseId));
        }
        session(Role.OPERATOR, true);
        assertStatus(403, () -> service.investigators(actor, session, caseId));
        session(Role.OPERATOR, false);
        when(cases.findByIdAndWorkspaceId(caseId, workspace)).thenReturn(Optional.empty());
        assertStatus(404, () -> service.investigators(actor, session, caseId));
        verifyNoInteractions(accounts);
    }

    @Test
    void assignedInvestigatorReadsOnlyLinkedAlertsAndLosesAccessAfterReassignment() {
        session(Role.INVESTIGATOR, false);
        when(cases.findByIdAndWorkspaceId(caseId, workspace)).thenReturn(Optional.of(caseRecord));
        assertStatus(404, () -> service.alerts(actor, session, caseId));
        verifyNoInteractions(links, detection);
        caseRecord.assign(actor, Instant.now());
        UUID alertId = UUID.randomUUID(), transactionId = UUID.randomUUID();
        when(links.findByCaseId(caseId)).thenReturn(List.of(new CaseAlert(caseId, alertId)));
        var alert = new Alert(alertId, transactionId, UUID.randomUUID(), "AI", List.of(), Instant.now(), 0, false);
        when(detection.eligibleAlert(workspace, alertId)).thenReturn(alert);
        assertThat(service.alerts(actor, session, caseId)).containsExactly(alert);
        caseRecord.assign(UUID.randomUUID(), Instant.now());
        assertStatus(404, () -> service.alerts(actor, session, caseId));
        verify(detection, times(1)).eligibleAlert(workspace, alertId);
    }

    @Test
    void alertsRejectForeignOrMissingCasesAndPlatformRoles() {
        session(Role.OPERATOR, false);
        when(cases.findByIdAndWorkspaceId(caseId, workspace)).thenReturn(Optional.empty());
        assertStatus(404, () -> service.alerts(actor, session, caseId));
        session(Role.PLATFORM_ADMIN, false);
        assertStatus(403, () -> service.alerts(actor, session, caseId));
        session(Role.INVESTIGATOR, true);
        assertStatus(403, () -> service.alerts(actor, session, caseId));
        verifyNoInteractions(links, detection);
    }

    @Test
    void reportSubmissionStoresAttachmentInAnImmutableReportAndHidesTheStorageReference() {
        session(Role.INVESTIGATOR, false);
        caseRecord.assign(actor, Instant.now());
        ReflectionTestUtils.setField(caseRecord, "version", 0L);
        when(cases.findByIdAndWorkspaceId(caseId, workspace)).thenReturn(Optional.of(caseRecord));
        when(clock.instant()).thenReturn(Instant.now());
        when(protector.encrypt(anyString(), anyString())).thenAnswer(i -> i.getArgument(1));
        when(protector.decrypt(anyString(), anyString())).thenAnswer(i -> i.getArgument(1));
        when(reports.saveAndFlush(any())).thenAnswer(i -> i.getArgument(0));
        byte[] bytes = {1, 2, 3};
        when(files.store(workspace + ":case:" + caseId + ":report:1:attachment", bytes))
                .thenReturn("cloudinary:synthetic:asset");
        var request = new CaseRequests.Report(0L, "Synthetic findings", CaseRequests.Conclusion.FALSE_ALERT);
        var response = service.submitWithAttachment(actor, session, caseId, request, "evidence.pdf", bytes);
        assertThat(response.attachment().fileName()).isEqualTo("evidence.pdf");
        assertThat(response.attachment().byteSize()).isEqualTo(3);
        assertThat(json.valueToTree(response).toString()).doesNotContain("cloudinary", "storage");
        assertThat(caseRecord.getStatus()).isEqualTo("PENDING_REVIEW");
        verify(reports).saveAndFlush(any());
        assertStatus(409, () -> service.submitWithAttachment(actor, session, caseId, request, "again.pdf", bytes));
        verify(files, times(1)).store(anyString(), any());
    }

    @Test
    void reportAttachmentsRespectAssignmentCaseAndReportScopeBeforeReadingStorage() {
        session(Role.INVESTIGATOR, false);
        when(cases.findByIdAndWorkspaceId(caseId, workspace)).thenReturn(Optional.of(caseRecord));
        UUID reportId = UUID.randomUUID();
        assertStatus(404, () -> service.reportAttachment(actor, session, caseId, reportId));
        verifyNoInteractions(reports, files);
        caseRecord.assign(actor, Instant.now());
        when(reports.findByIdAndCaseId(reportId, caseId)).thenReturn(Optional.empty());
        assertStatus(404, () -> service.reportAttachment(actor, session, caseId, reportId));
        var report = new InvestigationReport(caseId, 1, actor,
                "{\"attachment\":{\"fileName\":\"file.pdf\",\"byteSize\":3,\"storage\":\"reference\"}}", Instant.now());
        when(reports.findByIdAndCaseId(reportId, caseId)).thenReturn(Optional.of(report));
        when(protector.decrypt(anyString(), anyString())).thenAnswer(i -> i.getArgument(1));
        when(files.read(workspace + ":case:" + caseId + ":report:1:attachment", "reference"))
                .thenReturn(new byte[] {1, 2, 3});
        assertThat(service.reportAttachment(actor, session, caseId, reportId)).containsExactly(1, 2, 3);
        caseRecord.assign(UUID.randomUUID(), Instant.now());
        assertStatus(404, () -> service.reportAttachment(actor, session, caseId, reportId));
        verify(files, times(1)).read(anyString(), anyString());
    }

    void assertStatus(int status, Runnable action) {
        assertThatThrownBy(action::run).isInstanceOfSatisfying(ResponseStatusException.class,
                error -> assertThat(error.getStatusCode().value()).isEqualTo(status));
    }
}
