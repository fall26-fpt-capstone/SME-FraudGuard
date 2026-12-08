package com.fraudguard;

import com.fasterxml.jackson.databind.*;
import com.fraudguard.auth.dto.request.LoginRequest;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.entity.Account;
import com.fraudguard.auth.repository.AccountRepository;
import com.fraudguard.subscription.dto.response.PlanType;
import com.fraudguard.subscription.entity.*;
import com.fraudguard.subscription.repository.*;
import com.fraudguard.subscription.service.SubscriptionService;
import com.fraudguard.integration.payment.service.VnpayGateway;
import com.fraudguard.integration.payment.dto.VnpayMessages.VerifiedPayment;
import com.fraudguard.workspace.entity.*;
import com.fraudguard.workspace.repository.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.*;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.time.format.DateTimeFormatter;
import java.util.*;
import java.util.concurrent.*;
import java.util.stream.Collectors;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties={"payment.vnpay.enabled=true","payment.vnpay.tmn-code=TEST0001",
        "payment.vnpay.hash-secret=Synthetic-integration-secret", "payment.vnpay.return-url=https://merchant.example.test/api/v1/payments/vnpay/return"})
@AutoConfigureMockMvc(print=MockMvcPrint.NONE)
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker=true)
class SubscriptionLifecycleIT {
    private static final String PASSWORD="Synthetic-plan-password-123";
    private static final String HASH=new BCryptPasswordEncoder(4).encode(PASSWORD);
    @Container @ServiceConnection static final PostgreSQLContainer<?> POSTGRES=new PostgreSQLContainer<>("postgres:16-alpine");
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AccountRepository accounts;
    @Autowired WorkspaceRepository workspaces;
    @Autowired SpecificationRepository specifications;
    @Autowired StaffAssignmentRepository assignments;
    @Autowired WorkspaceHandoverRepository handovers;
    @Autowired PlanOfferRepository offers;
    @Autowired PlanPurchaseRepository purchases;
    @Autowired SubscriptionTermRepository terms;
    @Autowired SubscriptionService service;
    @Autowired org.springframework.jdbc.core.JdbcTemplate jdbc;
    @SpyBean SubscriptionEventRepository events;
    @SpyBean VnpayGateway gateway;
    @MockBean Clock clock;
    private volatile Instant now;
    private Workspace workspace;
    private PlanOffer paid,free;
    private String admin,sme,staff,other,operator,setup;
    private UUID staffId,release;

    @BeforeEach void prepare() throws Exception {
        now=Instant.parse("2028-01-31T03:00:00Z");
        when(clock.instant()).thenAnswer(i->now); when(clock.getZone()).thenReturn(ZoneOffset.UTC);
        workspace=workspace();
        admin=token(Role.PLATFORM_ADMIN,null,true); sme=token(Role.SME_ADMIN,workspace,true);
        other=token(Role.SME_ADMIN,workspace(),true); staff=token(Role.IMPLEMENTATION_STAFF,null,true);
        operator=token(Role.OPERATOR,workspace,true); setup=token(Role.SME_ADMIN,workspace,false);
        staffId=UUID.fromString(json.readTree(Base64.getUrlDecoder().decode(staff.split("\\.")[1])).path("sub").asText());
        assignments.saveAndFlush(new StaffAssignment(workspace.getId(),staffId));
        specifications.saveAndFlush(new OnboardingSpecification(workspace.getId(),"Synthetic policy",null,null));
        paid=offers.saveAndFlush(new PlanOffer("Paid "+UUID.randomUUID(),"Synthetic plan",PlanType.SUBSCRIPTION,
                new BigDecimal("299000"),new BigDecimal("2990000"),"VND","Tax included",true));
        free=offers.saveAndFlush(new PlanOffer("Free "+UUID.randomUUID(),"Synthetic Free",PlanType.FREE,
                BigDecimal.ZERO,BigDecimal.ZERO,"VND","No charge",true));
        release=UUID.randomUUID();
    }

    @Test void initialTermStartsOnlyAfterAllGatesAndActivationDoesNotRestartIt() throws Exception {
        allocate(paid,"MONTH");
        mvc.perform(delete("/api/v1/plan-offers/"+paid.getId()).param("version","0").header("Authorization","Bearer "+admin)).andExpect(status().isConflict());
        mvc.perform(get(wpath("/initial-plan")).header("Authorization","Bearer "+admin)).andExpect(status().isOk()).andExpect(jsonPath("$.offerId").value(paid.getId().toString()));
        mvc.perform(get(wpath("/initial-plan")).header("Authorization","Bearer "+other)).andExpect(status().isNotFound());
        assertThat(service.entitlement(workspace.getId(),now).planType()).isEqualTo(PlanType.FREE);
        activation(sme,0,true).andExpect(status().isConflict());
        ready(); activation(sme,0,true).andExpect(status().isConflict());
        review(admin,true,null).andExpect(status().isOk());
        activation(sme,handover().path("version").asLong(),false).andExpect(status().isBadRequest());
        activation(other,handover().path("version").asLong(),true).andExpect(status().isNotFound());
        long version=handover().path("version").asLong();
        activation(sme,version,true).andExpect(status().isOk()).andExpect(jsonPath("$.stage").value("ACTIVE"));
        var initial=service.entitlement(workspace.getId(),now);
        assertThat(initial.validFrom()).isEqualTo(now);
        assertThat(initial.validUntil()).isEqualTo(Instant.parse("2028-02-29T03:00:00Z"));
        now=now.plusSeconds(86400);
        activation(sme,version,true).andExpect(status().isOk());
        assertThat(service.entitlement(workspace.getId(),now)).isEqualTo(initial);
        allocateAction(paid,"MONTH").andExpect(status().isConflict());
        now=initial.validUntil();
        current().andExpect(jsonPath("$.planType").value("FREE")).andExpect(jsonPath("$.canCreateCases").value(false));
        assertThat(service.entitlement(workspace.getId(),initial.validFrom()).planType()).isEqualTo(PlanType.SUBSCRIPTION);
    }

    @Test void readinessApprovalAndAssignmentMustRemainCurrent() throws Exception {
        allocate(free,null); ready(); review(staff,true,null).andExpect(status().isForbidden());
        review(admin,false,"Revise policy").andExpect(status().isOk()).andExpect(jsonPath("$.stage").value("CHANGES_REQUESTED"));
        activation(sme,handover().path("version").asLong(),true).andExpect(status().isConflict());
        ready(); review(admin,true,null).andExpect(status().isOk());
        var spec=specifications.findById(workspace.getId()).orElseThrow(); spec.update("Revised",null,null); specifications.saveAndFlush(spec);
        activation(sme,handover().path("version").asLong(),true).andExpect(status().isConflict());
        var state=handovers.findById(workspace.getId()).orElseThrow();state.configurationSaved(1,1);state.ready(release,staffId,now); handovers.saveAndFlush(state);
        review(admin,true,null).andExpect(status().isOk());
        var assignment=assignments.findByWorkspaceIdAndStaffId(workspace.getId(),staffId).orElseThrow();assignment.remove();assignments.saveAndFlush(assignment);
        activation(sme,handover().path("version").asLong(),true).andExpect(status().isConflict());
    }

    @Test void verifiedReturnAppliesWithoutIpnAndEitherCallbackReplaysSafely() throws Exception {
        active(free,null); var p=create(UUID.randomUUID(),"MONTH"); var fields=callback(p,"00","00","1234567");
        notification("return",fields).andExpect(jsonPath("$.status").value("PAID")).andExpect(jsonPath("$.entitlementApplied").value(true));
        current().andExpect(jsonPath("$.planType").value("SUBSCRIPTION"));
        notification("ipn",fields).andExpect(jsonPath("$.RspCode").value("02"));
        notification("return",fields).andExpect(jsonPath("$.entitlementApplied").value(true));
        assertThat(terms.findAll().stream().filter(t->t.getWorkspaceId().equals(workspace.getId()))).hasSize(1);
        assertThat(revenue()).hasSize(1);
        mvc.perform(get("/api/v1/subscription/purchases/"+p.path("id").asText()).header("Authorization","Bearer "+other)).andExpect(status().isNotFound());
    }

    @Test void initialAllocationSnapshotsPriceAndRecognizesRevenueOnlyAtActivation() throws Exception {
        allocate(paid,"MONTH");
        assertThat(revenue()).isEmpty();
        paid.update(paid.getName(),"Changed after allocation",PlanType.SUBSCRIPTION,new BigDecimal("399000"),paid.getAnnualPrice(),"VND","Changed tax",true);
        offers.saveAndFlush(paid);
        ready();review(admin,true,null).andExpect(status().isOk());
        long version=handover().path("version").asLong();
        activation(sme,version,true).andExpect(status().isOk());
        activation(sme,version,true).andExpect(status().isOk());
        var money=json.readTree(revenue().getFirst());
        assertThat(money.path("source").asText()).isEqualTo("PLATFORM_ALLOCATION");
        assertThat(money.path("amount").decimalValue()).isEqualByComparingTo("299000");
        assertThat(money.path("taxTreatment").asText()).isEqualTo("Tax included");
        assertThat(revenue()).hasSize(1);
        assertThat(service.entitlement(workspace.getId(),now).validFrom()).isEqualTo(now);
    }

    @Test void returnAndIpnArrivingTogetherApplyOneTermAndOneRevenueEvent() throws Exception {
        active(free,null);var p=create(UUID.randomUUID(),"MONTH");var fields=callback(p,"00","00","6234567");
        var route=new java.util.concurrent.atomic.AtomicInteger();
        var responses=concurrent(()->{
            String channel=route.getAndIncrement()==0?"return":"ipn";
            var response=body(notification(channel,fields).andReturn());
            return channel+":"+response.path(channel.equals("return")?"status":"RspCode").asText();
        });
        assertThat(responses).contains("return:PAID");
        assertThat(responses.stream().filter(x->x.startsWith("ipn:"))).allMatch(x->Set.of("ipn:00","ipn:02").contains(x));
        assertThat(terms.findAll().stream().filter(t->t.getWorkspaceId().equals(workspace.getId()))).hasSize(1);
        assertThat(revenue()).hasSize(1);
        var money=json.readTree(revenue().getFirst());
        assertThat(money.path("source").asText()).isEqualTo("VNPAY");
        assertThat(money.path("amount").decimalValue()).isEqualByComparingTo("299000");
    }

    @Test void legacyUnactivatedAllocationMustRefreshPriceBeforeStartingRevenue() throws Exception {
        allocate(paid,"MONTH");ready();review(admin,true,null).andExpect(status().isOk());
        jdbc.update("UPDATE workspace_plan_allocations SET offer_version=NULL,amount=NULL,currency=NULL,tax_treatment=NULL WHERE workspace_id=?",workspace.getId());
        activation(sme,handover().path("version").asLong(),true).andExpect(status().isConflict());
        assertThat(service.entitlement(workspace.getId(),now).planType()).isEqualTo(PlanType.FREE);
        assertThat(revenue()).isEmpty();
        var version=jdbc.queryForObject("SELECT version FROM workspace_plan_allocations WHERE workspace_id=?",Long.class,workspace.getId());
        call(put(wpath("/initial-plan")),admin,Map.of("version",version,"offerId",paid.getId(),"offerVersion",paid.getVersion(),"period","MONTH"))
                .andExpect(status().isOk());
        activation(sme,handover().path("version").asLong(),true).andExpect(status().isOk());
        assertThat(revenue()).hasSize(1);
    }

    @Test void unsignedMismatchedAndOutOfWindowReturnsNeverGrant() throws Exception {
        active(free,null);var p=create(UUID.randomUUID(),"MONTH");
        mvc.perform(get("/api/v1/payments/vnpay/return").param("vnp_ResponseCode","00").param("vnp_SecureHash","bad"))
                .andExpect(status().isBadRequest());
        var wrongAmount=callback(p,"00","00","7234567");wrongAmount.put("vnp_Amount","100");
        signedNotification("return",wrongAmount).andExpect(status().isBadRequest());
        var late=callback(p,"00","00","7234567");late.put("vnp_PayDate","20280131110000");
        signedNotification("return",late).andExpect(status().isConflict());
        current().andExpect(jsonPath("$.planType").value("FREE"));
        assertThat(revenue()).isEmpty();
        assertThat(purchases.findById(UUID.fromString(p.path("id").asText())).orElseThrow().getStatus()).isEqualTo("PENDING");
    }

    @Test void unsuccessfulReturnRecordsStatusWithoutEntitlementOrRevenue() throws Exception {
        active(free,null);
        var pending=create(UUID.randomUUID(),"MONTH");
        notification("return",callback(pending,"00","01","0")).andExpect(jsonPath("$.status").value("PENDING"));
        notification("return",callback(pending,"24","02","0")).andExpect(jsonPath("$.status").value("CANCELLED"));
        var failed=create(UUID.randomUUID(),"MONTH");
        notification("return",callback(failed,"07","02","0")).andExpect(jsonPath("$.status").value("FAILED"));
        current().andExpect(jsonPath("$.planType").value("FREE"));
        assertThat(revenue()).isEmpty();
    }

    @Test void returnFailureRollsBackAndRetryCanApplyPayment() throws Exception {
        active(free,null);var p=create(UUID.randomUUID(),"MONTH");var fields=callback(p,"00","00","8234567");
        doThrow(new DataAccessResourceFailureException("Synthetic outage")).when(events).save(any());
        try { signedNotification("return",fields).andExpect(status().isServiceUnavailable()); }
        finally { reset(events); }
        assertThat(purchases.findById(UUID.fromString(p.path("id").asText())).orElseThrow().getStatus()).isEqualTo("PENDING");
        assertThat(revenue()).isEmpty();
        notification("return",fields).andExpect(jsonPath("$.entitlementApplied").value(true));
        assertThat(revenue()).hasSize(1);
    }

    private List<String> revenue() {
        return jdbc.queryForList("SELECT details FROM subscription_events WHERE workspace_id=? AND action='REVENUE_RECOGNIZED'",String.class,workspace.getId());
    }

    @Test void failedCancelledPendingTamperedUnknownAndWrongAmountDoNotGrant() throws Exception {
        active(free,null); var p=create(UUID.randomUUID(),"MONTH");
        var fields=callback(p,"00","00","1234568");fields.put("vnp_Amount","100");
        notification("ipn",fields).andExpect(jsonPath("$.RspCode").value("04"));
        fields=callback(p,"00","00","1234568");fields.put("vnp_TxnRef","unknown");
        notification("ipn",fields).andExpect(jsonPath("$.RspCode").value("01"));
        mvc.perform(get("/api/v1/payments/vnpay/ipn").param("vnp_SecureHash","bad")).andExpect(status().isOk()).andExpect(jsonPath("$.RspCode").value("97"));
        notification("ipn",callback(p,"00","01","0")).andExpect(jsonPath("$.RspCode").value("00"));
        notification("ipn",callback(p,"24","02","0")).andExpect(jsonPath("$.RspCode").value("00"));
        notification("ipn",callback(p,"00","00","1234568")).andExpect(jsonPath("$.RspCode").value("99"));
        var failed=create(UUID.randomUUID(),"MONTH");
        notification("ipn",callback(failed,"07","02","0")).andExpect(jsonPath("$.RspCode").value("00"));
        current().andExpect(jsonPath("$.planType").value("FREE"));
    }

    @Test void priceSnapshotRequestIdAndValidationProtectQuotes() throws Exception {
        attemptPurchase(sme,UUID.randomUUID(),"MONTH").andExpect(status().isConflict()); active(free,null);
        UUID request=UUID.randomUUID();var p=create(request,"MONTH");
        paid.update(paid.getName(),"Edited",PlanType.SUBSCRIPTION,new BigDecimal("399000"),paid.getAnnualPrice(),"VND","New tax",true);paid=offers.saveAndFlush(paid);
        // The same idempotency key returns its original quote even after a catalogue revision.
        var replay=call(post("/api/v1/subscription/purchases"),sme,Map.of("requestId",request,"offerId",paid.getId(),"offerVersion",0,"period","MONTH"));
        replay.andExpect(status().isOk()).andExpect(jsonPath("$.id").value(p.path("id").asText())).andExpect(jsonPath("$.amount").value(299000));
        attemptPurchase(sme,request,"YEAR").andExpect(status().isConflict());
        call(post("/api/v1/subscription/purchases"),sme,Map.of("requestId",UUID.randomUUID(),"offerId",paid.getId(),"offerVersion",0,"period","MONTH")).andExpect(status().isConflict());
        call(post("/api/v1/subscription/purchases"),sme,Map.of("requestId",UUID.randomUUID(),"offerId",paid.getId(),"offerVersion",paid.getVersion(),"period","MONTH","amount",1)).andExpect(status().isBadRequest());
        notification("ipn",callback(p,"00","00","1234569")).andExpect(jsonPath("$.RspCode").value("00"));
    }

    @Test void concurrentDuplicatePaymentsAndDistinctRenewalsNeverDoubleApplyOrOverlap() throws Exception {
        active(free,null);var p=create(UUID.randomUUID(),"MONTH");var fields=callback(p,"00","00","2234567");
        var results=concurrent(()->body(notification("ipn",fields).andReturn()).path("RspCode").asText());
        assertThat(results).containsExactlyInAnyOrder("00","02");
        Instant firstExpiry=service.entitlement(workspace.getId(),now).validUntil();
        var second=create(UUID.randomUUID(),"YEAR");var third=create(UUID.randomUUID(),"MONTH");
        var start=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(2)) {
            var a=pool.submit(()->{start.await();return body(notification("ipn",callback(second,"00","00","2234568")).andReturn()).path("RspCode").asText();});
            var b=pool.submit(()->{start.await();return body(notification("ipn",callback(third,"00","00","2234569")).andReturn()).path("RspCode").asText();});
            start.countDown(); assertThat(List.of(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS))).containsOnly("00");
        }
        var own=terms.findAll().stream().filter(t->t.getWorkspaceId().equals(workspace.getId())).sorted(Comparator.comparing(SubscriptionTerm::getStartsAt)).toList();
        assertThat(own).hasSize(3);assertThat(own.get(1).getStartsAt()).isEqualTo(firstExpiry);assertThat(own.get(2).getStartsAt()).isEqualTo(own.get(1).getExpiresAt());
    }

    @Test void databaseFailureRollsBackPaymentAndRetrySucceeds() throws Exception {
        active(free,null);var p=create(UUID.randomUUID(),"MONTH");var fields=callback(p,"00","00","3234567");
        doThrow(new DataAccessResourceFailureException("Synthetic outage")).when(events).save(any());
        try { notification("ipn",fields).andExpect(jsonPath("$.RspCode").value("99")); }
        finally { reset(events); }
        assertThat(purchases.findById(UUID.fromString(p.path("id").asText())).orElseThrow().getStatus()).isEqualTo("PENDING");
        assertThat(service.entitlement(workspace.getId(),now).planType()).isEqualTo(PlanType.FREE);
        notification("ipn",fields).andExpect(jsonPath("$.RspCode").value("00"));
    }

    @Test void leapYearAnnualExpiryAndDuplicateProviderReferenceAreSafe() throws Exception {
        now=Instant.parse("2028-02-29T03:00:00Z"); active(paid,"YEAR");
        assertThat(service.entitlement(workspace.getId(),now).validUntil()).isEqualTo(Instant.parse("2029-02-28T03:00:00Z"));
        var p=create(UUID.randomUUID(),"MONTH");notification("ipn",callback(p,"00","00","4234567")).andExpect(jsonPath("$.RspCode").value("00"));
        var next=create(UUID.randomUUID(),"MONTH");notification("ipn",callback(next,"00","00","4234567")).andExpect(jsonPath("$.RspCode").value("99"));
    }

    @Test void reconcileUsesVerifiedServerResultAndRepeatDoesNotCallProviderOrExtendAgain() throws Exception {
        active(free,null);var p=create(UUID.randomUUID(),"MONTH");String reference=p.path("id").asText().replace("-","");
        var result=new VerifiedPayment(reference,29900000,"5234567","00","00",now,"FraudGuard subscription "+reference);
        doReturn(result).when(gateway).query(any(),any(),any());
        try {
            for(int i=0;i<2;i++) call(post("/api/v1/subscription/purchases/"+p.path("id").asText()+"/reconcile"),sme,Map.of())
                    .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("PAID"));
            verify(gateway,times(1)).query(any(),any(),any());
            assertThat(terms.findAll().stream().filter(t->t.getWorkspaceId().equals(workspace.getId()))).hasSize(1);
        } finally { reset(gateway); }
    }

    @Test void rolesSetupPaginationAndStaleApprovalsAreRejected() throws Exception {
        for(var token:List.of(staff,admin,operator,setup)) {
            mvc.perform(get("/api/v1/subscription/current").header("Authorization","Bearer "+token)).andExpect(status().isForbidden());
            attemptPurchase(token,UUID.randomUUID(),"MONTH").andExpect(status().isForbidden());
        }
        mvc.perform(get("/api/v1/subscription/current")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/subscription/offers?size=101").header("Authorization","Bearer "+sme)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/v1/subscription/purchases?size=0").header("Authorization","Bearer "+sme)).andExpect(status().isBadRequest());
        allocate(free,null);ready();review(admin,true,null).andExpect(status().isOk());
        activation(sme,0,true).andExpect(status().isConflict());
        call(post(wpath("/handover/changes")),sme,Map.of("version",handover().path("version").asLong(),"comment","Need changes")).andExpect(status().isOk());
        activation(sme,handover().path("version").asLong(),true).andExpect(status().isConflict());
    }

    private Workspace workspace() { return workspaces.saveAndFlush(new Workspace("plan-"+UUID.randomUUID(),"Synthetic plan "+UUID.randomUUID(),"Synthetic","test@example.test",null)); }
    private void ready() { var s=handovers.findById(workspace.getId()).orElse(new WorkspaceHandover(workspace.getId()));s.configurationSaved(0,0);s.ready(release,staffId,now);handovers.saveAndFlush(s); }
    private JsonNode handover() throws Exception { return body(mvc.perform(get(wpath("/handover")).header("Authorization","Bearer "+sme)).andExpect(status().isOk()).andReturn()); }
    private ResultActions review(String token,boolean approved,String comment) throws Exception { var payload=new HashMap<String,Object>();payload.put("version",handover().path("version").asLong());payload.put("releaseId",release);payload.put("approved",approved);payload.put("comment",comment);return call(post(wpath("/handover/review")),token,payload); }
    private ResultActions activation(String token,long version,boolean accepted) throws Exception { return call(post(wpath("/activation")),token,Map.of("version",version,"releaseId",release,"accepted",accepted)); }
    private ResultActions allocateAction(PlanOffer offer,String period) throws Exception { var data=new HashMap<String,Object>();data.put("offerId",offer.getId());data.put("offerVersion",offer.getVersion());data.put("period",period);return call(put(wpath("/initial-plan")),admin,data); }
    private void allocate(PlanOffer offer,String period) throws Exception { allocateAction(offer,period).andExpect(status().isOk()); }
    private void active(PlanOffer offer,String period) throws Exception { allocate(offer,period);ready();review(admin,true,null).andExpect(status().isOk());activation(sme,handover().path("version").asLong(),true).andExpect(status().isOk()); }
    private ResultActions current() throws Exception { return mvc.perform(get("/api/v1/subscription/current").header("Authorization","Bearer "+sme)).andExpect(status().isOk()); }
    private ResultActions attemptPurchase(String token,UUID request,String period) throws Exception { return call(post("/api/v1/subscription/purchases"),token,Map.of("requestId",request,"offerId",paid.getId(),"offerVersion",paid.getVersion(),"period",period)); }
    private JsonNode create(UUID request,String period) throws Exception { return body(attemptPurchase(sme,request,period).andExpect(status().isOk()).andReturn()); }
    private Map<String,String> callback(JsonNode purchase,String response,String state,String transaction) {
        var fields=new TreeMap<String,String>();String reference=purchase.path("id").asText().replace("-","");
        fields.put("vnp_TmnCode","TEST0001");fields.put("vnp_TxnRef",reference);fields.put("vnp_Amount",purchase.path("amount").decimalValue().multiply(BigDecimal.valueOf(100)).toBigIntegerExact().toString());
        fields.put("vnp_OrderInfo","FraudGuard subscription "+reference);fields.put("vnp_ResponseCode",response);fields.put("vnp_TransactionStatus",state);fields.put("vnp_TransactionNo",transaction);
        fields.put("vnp_PayDate",DateTimeFormatter.ofPattern("yyyyMMddHHmmss").format(now.atZone(ZoneId.of("Asia/Ho_Chi_Minh"))));return fields;
    }
    private ResultActions notification(String route,Map<String,String> fields) throws Exception {
        return signedNotification(route,fields).andExpect(status().isOk());
    }
    private ResultActions signedNotification(String route,Map<String,String> fields) throws Exception {
        String canonical=new TreeMap<>(fields).entrySet().stream().filter(e->!e.getValue().isEmpty()).map(e->encode(e.getKey())+"="+encode(e.getValue())).collect(Collectors.joining("&"));
        var mac=Mac.getInstance("HmacSHA512");mac.init(new SecretKeySpec("Synthetic-integration-secret".getBytes(StandardCharsets.UTF_8),"HmacSHA512"));
        var builder=get("/api/v1/payments/vnpay/"+route);fields.forEach(builder::param);builder.param("vnp_SecureHash",HexFormat.of().formatHex(mac.doFinal(canonical.getBytes(StandardCharsets.UTF_8))));return mvc.perform(builder);
    }
    private List<String> concurrent(Callable<String> action) throws Exception { var start=new CountDownLatch(1);try(var pool=Executors.newFixedThreadPool(2)){Callable<String> run=()->{start.await();return action.call();};var a=pool.submit(run);var b=pool.submit(run);start.countDown();return List.of(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS));} }
    private String encode(String value) { return URLEncoder.encode(value,StandardCharsets.UTF_8); }
    private String wpath(String suffix) { return "/api/v1/workspaces/"+workspace.getId()+suffix; }
    private ResultActions call(MockHttpServletRequestBuilder builder,String token,Object data) throws Exception { return mvc.perform(builder.header("Authorization","Bearer "+token).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(data))); }
    private JsonNode body(MvcResult result) throws Exception { return json.readTree(result.getResponse().getContentAsString()); }
    private String token(Role role,Workspace target,boolean ready) throws Exception {
        var account=new Account("plan-"+UUID.randomUUID(),HASH,role,target==null?null:target.getId(),target==null?null:target.getWorkspaceKey());if(ready)account.changePassword(HASH);accounts.saveAndFlush(account);
        return body(mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(new LoginRequest(account.getLoginName(),PASSWORD,role.isPlatformRole()?LoginRequest.Portal.PLATFORM:LoginRequest.Portal.ENTERPRISE,target==null?null:target.getWorkspaceKey())))).andExpect(status().isOk()).andReturn()).path("accessToken").asText();
    }
}
