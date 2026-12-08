package com.fraudguard;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fraudguard.auth.service.AuthService;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {"auth.jwt.secret=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", "spring.autoconfigure.exclude="
        + "org.springframework.boot.autoconfigure.jdbc.DataSourceAutoConfiguration,"
        + "org.springframework.boot.autoconfigure.orm.jpa.HibernateJpaAutoConfiguration,"
        + "org.springframework.boot.autoconfigure.flyway.FlywayAutoConfiguration"})
@AutoConfigureMockMvc
@ActiveProfiles("local")
class SwaggerTest {
    @MockBean com.fraudguard.subscription.service.SubscriptionAnalyticsService subscriptionAnalyticsService;
    @MockBean com.fraudguard.configuration.service.ConfigurationApplicationService configurationApplicationService;
    @MockBean com.fraudguard.auth.service.PasswordRecoveryService passwordRecoveryService;
    @MockBean com.fraudguard.detection.service.AiConnectionService aiConnectionService;
    @MockBean com.fraudguard.notification.service.EmailDeliveryService emailDeliveryService;
    @MockBean com.fraudguard.reporting.service.PlatformMonitoringService platformMonitoringService;
    @MockBean com.fraudguard.configuration.service.RuleLibraryService ruleLibraryService;
    @MockBean com.fraudguard.workspace.service.OnboardingDocumentService onboardingDocumentService;
    @MockBean com.fraudguard.ingestion.service.ImportService importService;
    @MockBean com.fraudguard.reporting.service.ReportingService reportingService;
    @MockBean com.fraudguard.audit.service.AuditService auditService;
    @MockBean com.fraudguard.notification.service.NotificationService notificationService;
    @MockBean com.fraudguard.investigation.service.InvestigationService investigationService;
    @MockBean com.fraudguard.ingestion.service.MerchantConnectionService merchantConnectionService;
    @MockBean com.fraudguard.ingestion.service.WooCommerceIngestionService wooCommerceIngestionService;
    @MockBean com.fraudguard.ingestion.service.IngestionService ingestionService;
    @MockBean com.fraudguard.detection.service.DetectionService detectionService;
    @MockBean com.fraudguard.member.service.PersonnelService personnelService;
    @MockBean com.fraudguard.auth.service.AccountProvisioningService accountProvisioningService;
    @MockBean com.fraudguard.subscription.service.SubscriptionService subscriptionService;
    @MockBean com.fraudguard.workspace.service.HandoverService handoverService;
    @MockBean com.fraudguard.configuration.service.ConfigurationService configurationService;
    @MockBean com.fraudguard.workspace.service.ConsultationService consultationService;
    @MockBean com.fraudguard.workspace.service.WorkspaceService workspaceService;
    @MockBean com.fraudguard.subscription.service.PlanOfferService planOfferService;
    @MockBean
    AuthService authService;

    @Autowired
    MockMvc mvc;

    @Test
    void localProfileServesOpenApiAndSwaggerUi() throws Exception {
        mvc.perform(get("/v3/api-docs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.openapi").value("3.0.1"))
                .andExpect(jsonPath("$.paths['/api/v1/workspaces/{workspaceId}/woocommerce-connections'].post").exists())
                .andExpect(jsonPath("$.paths['/api/v1/workspaces/{workspaceId}/woocommerce-connections/{id}/rotate-secret'].post").exists())
                .andExpect(jsonPath("$.components.schemas.MerchantConnectionResponse.properties.webhookUrl").exists())
                .andExpect(jsonPath("$.components.schemas.MerchantConnectionResponse.properties.secret").doesNotExist())
                .andExpect(jsonPath("$.components.schemas.MerchantConnectionIssuedSecret.properties.secret").exists())
                .andExpect(jsonPath("$.components.securitySchemes.bearerAuth.scheme").value("bearer"))
                .andExpect(jsonPath("$.paths['/api/v1/auth/login'].post").exists())
                .andExpect(jsonPath("$.paths['/api/v1/auth/forgot-password'].post.security").doesNotExist())
                .andExpect(jsonPath("$.paths['/api/v1/auth/reset-password'].post.security").doesNotExist())
                .andExpect(jsonPath("$.paths['/api/v1/workspaces/{workspaceId}/personnel/{memberId}/unlock'].post.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/workspaces/{workspaceId}/personnel/{memberId}'].delete.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/auth/profile'].put.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.components.schemas.SessionResponse.properties.displayName.type").value("string"))
                .andExpect(jsonPath("$.components.schemas.WorkspaceHistoryResponse.properties.actorName.type").value("string"))
                .andExpect(jsonPath("$.components.schemas.LoginRequest.properties.workspaceKey.type").value("string"))
                .andExpect(jsonPath("$.components.schemas.LoginRequest.properties.workspaceId").doesNotExist())
                .andExpect(jsonPath("$.components.schemas.SessionResponse.properties.workspaceId.format").value("uuid"))
                .andExpect(jsonPath("$.components.schemas.SessionResponse.properties.workspaceKey.type").value("string"))
                .andExpect(jsonPath("$.paths['/api/v1/plan-offers'].post").exists())
                .andExpect(jsonPath("$.paths['/api/v1/plan-offers/{id}'].delete.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/subscription/purchases'].post.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/subscription/purchases'].post.requestBody.content['application/json'].schema['$ref']").value("#/components/schemas/CreatePlanPurchaseRequest"))
                .andExpect(jsonPath("$.components.schemas.CreatePlanPurchaseRequest.properties.checkoutUrl").doesNotExist())
                .andExpect(jsonPath("$.components.schemas.PlanPurchaseResponse.properties.checkoutUrl.type").value("string"))
                .andExpect(jsonPath("$.paths['/api/v1/workspaces/{workspaceId}/activation'].post.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/payments/vnpay/ipn'].get.security").doesNotExist())
                .andExpect(jsonPath("$.paths['/api/v1/ingestion/transactions'].post.security[0].ingestionApiKey").exists())
                .andExpect(jsonPath("$.paths['/api/v1/transactions'].get.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/alerts/{id}/review'].put.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/cases/{id}/notes'].post.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/reporting/reports'].post.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/notifications/{id}/email/retry'].post.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/platform/operations'].get.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/platform/dashboard'].get.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/cases'].post.requestBody.content['application/json'].schema['$ref']").value("#/components/schemas/CreateCaseRequest"))
                .andExpect(jsonPath("$.paths['/api/v1/cases/{id}/reports'].post.requestBody.content['application/json'].schema['$ref']").value("#/components/schemas/SubmitInvestigationReportRequest"))
                .andExpect(jsonPath("$.paths['/api/v1/workspaces/{workspaceId}/personnel'].post.requestBody.content['application/json'].schema['$ref']").value("#/components/schemas/CreatePersonnelRequest"))
                .andExpect(jsonPath("$.paths['/api/v1/workspaces'].get").exists())
                .andExpect(jsonPath("$.paths['/api/v1/workspaces/subdomains/suggestion'].get").exists())
                .andExpect(jsonPath("$.paths['/api/v1/workspaces/subdomains/availability'].get").exists())
                .andExpect(jsonPath("$.paths['/api/v1/members'].get").exists())
                .andExpect(jsonPath("$.paths['/api/v1/workspaces/{workspaceId}/configuration/draft'].put.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/workspaces/{workspaceId}/configuration/tests'].post").exists())
                .andExpect(jsonPath("$.paths['/api/v1/workspaces/{workspaceId}/configuration/releases/{releaseId}/readiness'].post").exists())
                .andExpect(jsonPath("$.paths['/api/v1/consultation-requests'].post").exists())
                .andExpect(jsonPath("$.paths['/api/v1/consultation-requests'].post.security").doesNotExist())
                .andExpect(jsonPath("$.paths['/api/v1/consultation-requests'].get.security[0].bearerAuth").exists())
                .andExpect(jsonPath("$.paths['/api/v1/consultation-requests/{id}'].get").exists())
                .andExpect(jsonPath("$.paths['/api/v1/consultation-requests/{id}/consulted'].post").exists())
                .andExpect(jsonPath("$.paths['/api/v1/auth/session'].get.security[0].bearerAuth").exists());
        mvc.perform(get("/swagger-ui/index.html"))
                .andExpect(status().isOk())
                .andExpect(content().string(org.hamcrest.Matchers.containsString("Swagger UI")));
    }
}
