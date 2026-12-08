package com.fraudguard;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fraudguard.auth.dto.request.LoginRequest;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.entity.Account;
import com.fraudguard.auth.repository.AccountRepository;
import com.fraudguard.subscription.dto.response.PlanType;
import com.fraudguard.subscription.entity.*;
import com.fraudguard.subscription.repository.*;
import com.fraudguard.workspace.entity.*;
import com.fraudguard.workspace.repository.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker = true)
@Transactional
class PlatformDashboardIT {
    private static final String PASSWORD = "Synthetic-dashboard-password-123";
    private static final String HASH = new BCryptPasswordEncoder(4).encode(PASSWORD);
    @Container @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16-alpine");
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AccountRepository accounts;
    @Autowired WorkspaceRepository workspaces;
    @Autowired WorkspaceHandoverRepository handovers;
    @Autowired PlanOfferRepository offers;
    @Autowired SubscriptionTermRepository terms;
    @Autowired SubscriptionEventRepository events;
    @MockBean Clock clock;
    private final Instant now = Instant.parse("2026-12-09T03:00:00Z");
    private Workspace active, expired;
    private String admin;

    @BeforeEach void prepare() throws Exception {
        when(clock.instant()).thenReturn(now);
        when(clock.getZone()).thenReturn(ZoneOffset.UTC);
        active = workspace(true);
        expired = workspace(true);
        workspace(false);
        admin = token(Role.PLATFORM_ADMIN, null, true);
        var offer = offers.saveAndFlush(new PlanOffer("Synthetic " + UUID.randomUUID(), "Synthetic plan",
                PlanType.SUBSCRIPTION, new BigDecimal("999"), new BigDecimal("9999"), "VND", "Tax included", true));
        // Consecutive historical/current terms must count one enterprise, not two terms.
        term(active, offer, now.minusSeconds(100), now);
        term(active, offer, now, now.plusSeconds(100));
        term(expired, offer, now.minusSeconds(100), now);
        event("2026-11-29T00:00:00Z", "REVENUE_RECOGNIZED", "VNPAY", "VND", "100");
        event("2026-11-30T16:59:59Z", "REVENUE_RECOGNIZED", "VNPAY", "VND", "50");
        event("2026-11-30T17:00:00Z", "REVENUE_RECOGNIZED", "PLATFORM_ALLOCATION", "VND", "200.125");
        event("2026-12-02T17:00:00Z", "REVENUE_RECOGNIZED", "VNPAY", "VND", "100.375");
        event("2026-12-03T17:00:00Z", "REVENUE_RECOGNIZED", "VNPAY", "VND", "9000");
        event("2026-12-01T00:00:00Z", "REVENUE_RECOGNIZED", "PLATFORM_ALLOCATION", "USD", "700");
        event("2026-12-01T00:00:00Z", "INITIAL_PLAN_ALLOCATED", "PLATFORM_ALLOCATION", "VND", "8000");
    }

    @Test void dashboardUsesRecognitionSnapshotsCurrencyAndVietnamExclusiveBoundaries() throws Exception {
        mvc.perform(request().header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.timezone").value("Asia/Ho_Chi_Minh"))
                .andExpect(jsonPath("$.period.previousFrom").value("2026-11-28"))
                .andExpect(jsonPath("$.enterprises.total").value(3))
                .andExpect(jsonPath("$.enterprises.activated").value(2))
                .andExpect(jsonPath("$.enterprises.onboarding").value(1))
                .andExpect(jsonPath("$.enterprises.subscription").value(1))
                .andExpect(jsonPath("$.enterprises.expiredSubscription").value(1))
                .andExpect(jsonPath("$.enterprises.free").value(1))
                .andExpect(jsonPath("$.availableOffers").value(1))
                .andExpect(jsonPath("$.revenue.recognizedAmount").value("300.5"))
                .andExpect(jsonPath("$.revenue.previousAmount").value("150"))
                .andExpect(jsonPath("$.revenue.changePercent").value("100.33"))
                .andExpect(jsonPath("$.revenue.recognitionCount").value(2))
                .andExpect(jsonPath("$.revenue.series[0].date").value("2026-12-01"))
                .andExpect(jsonPath("$.revenue.series[0].amount").value("200.125"))
                .andExpect(jsonPath("$.revenue.series[1].amount").value("0"))
                .andExpect(jsonPath("$.revenue.series[2].amount").value("100.375"));
        mvc.perform(request().param("currency", "USD").param("granularity", "MONTH")
                        .header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revenue.recognizedAmount").value("700"))
                .andExpect(jsonPath("$.revenue.series.length()").value(1))
                .andExpect(jsonPath("$.revenue.changePercent").isEmpty());
        mvc.perform(request().param("currency", "EUR").header("Authorization", "Bearer " + admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revenue.recognizedAmount").value("0"));
    }

    @Test void sessionRolesSetupAndQueryValidationAreEnforcedOverHttp() throws Exception {
        mvc.perform(request()).andExpect(status().isUnauthorized());
        for (var role : Role.values()) {
            if (role == Role.PLATFORM_ADMIN) continue;
            mvc.perform(request().header("Authorization", "Bearer " + token(role, role.isPlatformRole() ? null : active, true)))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(request().header("Authorization", "Bearer " + token(Role.PLATFORM_ADMIN, null, false)))
                .andExpect(status().isForbidden());
        for (String query : List.of("from=2026-12-01&to=2026-12-01", "from=2026-01-01&to=2028-01-01",
                "from=invalid&to=2026-12-04", "from=2026-12-01&to=2026-12-04&granularity=YEAR",
                "from=2026-12-01&to=2026-12-04&currency=vnd", "from=2026-12-01"))
            mvc.perform(get("/api/v1/platform/dashboard?" + query).header("Authorization", "Bearer " + admin))
                    .andExpect(status().isBadRequest());
        mvc.perform(post("/api/v1/auth/logout").header("Authorization", "Bearer " + admin))
                .andExpect(status().isNoContent());
        mvc.perform(request().header("Authorization", "Bearer " + admin)).andExpect(status().isUnauthorized());
    }

    private MockHttpServletRequestBuilder request() {
        return get("/api/v1/platform/dashboard").param("from", "2026-12-01").param("to", "2026-12-04");
    }

    private Workspace workspace(boolean activated) {
        var workspace = workspaces.saveAndFlush(new Workspace("dash-" + UUID.randomUUID(),
                "Synthetic " + UUID.randomUUID(), "Synthetic", "synthetic@example.test", null));
        if (activated) {
            var state = new WorkspaceHandover(workspace.getId());
            var actor = UUID.randomUUID();
            state.ready(UUID.randomUUID(), actor, now.minusSeconds(200));
            state.approve(actor, now.minusSeconds(200), null);
            state.activate(actor, now.minusSeconds(200));
            handovers.saveAndFlush(state);
        }
        return workspace;
    }

    private void term(Workspace workspace, PlanOffer offer, Instant start, Instant end) {
        terms.saveAndFlush(new SubscriptionTerm(workspace.getId(), offer.getId(), offer.getName(),
                "VNPAY", UUID.randomUUID(), start, end));
    }

    private void event(String at, String action, String source, String currency, String amount) throws Exception {
        events.save(new SubscriptionEvent(active.getId(), null, action, UUID.randomUUID(),
                json.writeValueAsString(Map.of("source", source, "currency", currency, "amount", new BigDecimal(amount))),
                Instant.parse(at)));
    }

    private String token(Role role, Workspace workspace, boolean ready) throws Exception {
        var account = new Account("dash-" + UUID.randomUUID(), HASH, role,
                workspace == null ? null : workspace.getId(), workspace == null ? null : workspace.getWorkspaceKey());
        if (ready) account.changePassword(HASH);
        accounts.saveAndFlush(account);
        var request = new LoginRequest(account.getLoginName(), PASSWORD,
                role.isPlatformRole() ? LoginRequest.Portal.PLATFORM : LoginRequest.Portal.ENTERPRISE,
                workspace == null ? null : workspace.getWorkspaceKey());
        var response = mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(request))).andExpect(status().isOk()).andReturn();
        return json.readTree(response.getResponse().getContentAsString()).path("accessToken").asText();
    }
}
