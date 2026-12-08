package com.fraudguard.subscription.service.impl;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fraudguard.auth.dto.response.*;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.audit.service.AuditService;
import com.fraudguard.integration.payment.dto.VnpayMessages.*;
import com.fraudguard.integration.payment.service.VnpayGateway;
import com.fraudguard.subscription.dto.BillingPeriod;
import com.fraudguard.subscription.dto.request.SubscriptionRequests;
import com.fraudguard.subscription.dto.response.*;
import com.fraudguard.subscription.dto.response.SubscriptionResponses.*;
import com.fraudguard.subscription.entity.*;
import com.fraudguard.subscription.mapper.PlanOfferMapper;
import com.fraudguard.subscription.repository.*;
import com.fraudguard.subscription.service.SubscriptionService;
import com.fraudguard.workspace.dto.request.HandoverRequests.Activate;
import com.fraudguard.workspace.dto.response.HandoverStatus;
import com.fraudguard.workspace.service.HandoverService;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.*;
import org.springframework.transaction.annotation.*;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;

@Service @Transactional
public class SubscriptionServiceImpl implements SubscriptionService {
    private static final ZoneId ZONE=ZoneId.of("Asia/Ho_Chi_Minh");
    private final AuthService auth;
    private final HandoverService handover;
    private final PlanOfferRepository offers;
    private final InitialPlanAllocationRepository allocations;
    private final SubscriptionTermRepository terms;
    private final PlanPurchaseRepository purchases;
    private final SubscriptionEventRepository events;
    private final VnpayGateway gateway;
    private final ObjectMapper json;
    private final Clock clock;
    private final TransactionTemplate transactions;
    private final AuditService audit;
    public SubscriptionServiceImpl(AuthService auth,HandoverService handover,PlanOfferRepository offers,
            InitialPlanAllocationRepository allocations,SubscriptionTermRepository terms,PlanPurchaseRepository purchases,
            SubscriptionEventRepository events,VnpayGateway gateway,ObjectMapper json,Clock clock,PlatformTransactionManager tx,AuditService audit) {
        this.auth=auth; this.handover=handover; this.offers=offers; this.allocations=allocations; this.terms=terms;
        this.purchases=purchases; this.events=events; this.gateway=gateway; this.json=json; this.clock=clock;
        transactions=new TransactionTemplate(tx);
        this.audit=audit;
    }
    public Allocation allocate(UUID actor,UUID session,UUID workspace,SubscriptionRequests.Allocate request) {
        var account=account(actor,session);
        if (account.role()!=Role.PLATFORM_ADMIN) throw forbidden();
        if (handover.planWorkspace(actor,session,workspace,true).activatedAt()!=null) throw conflict("Initial allocation is closed after activation");
        var offer=offer(request.offerId(),request.offerVersion());
        if ((offer.getPlanType()==PlanType.FREE)!=(request.period()==null)) throw bad("Free has no period; Subscription requires MONTH or YEAR");
        var allocation=allocations.findById(workspace).orElse(null);
        if (allocation==null) {
            if (request.version()!=null) throw conflict("No initial allocation exists; omit version");
            allocation=new InitialPlanAllocation(workspace);
        } else if (!Objects.equals(allocation.getVersion(),request.version())) throw conflict("Allocation changed; reload");
        allocation.allocate(offer,request.period(),actor,clock.instant()); allocations.saveAndFlush(allocation);
        var result=allocation(allocation); event(workspace,actor,"INITIAL_PLAN_ALLOCATED",workspace,result); return result;
    }
    @Transactional(readOnly=true)
    public Allocation allocation(UUID actor,UUID session,UUID workspace) {
        account(actor,session);
        handover.planWorkspace(actor,session,workspace,false);
        return allocation(allocations.findById(workspace).orElseThrow(()->missing("Initial allocation not found")));
    }
    public HandoverStatus activate(UUID actor,UUID session,UUID workspace,Activate request) {
        ownAdmin(actor,session); handover.planWorkspace(actor,session,workspace,true);
        var initial=allocations.findById(workspace).orElseThrow(()->conflict("Platform Admin must allocate an initial plan"));
        boolean startInitial=initial.getPlanType()==PlanType.SUBSCRIPTION && terms.findFirstByWorkspaceIdOrderByExpiresAtDesc(workspace).isEmpty();
        if (startInitial && initial.getAmount()==null)
            throw conflict("Platform Admin must refresh the initial plan to snapshot its price before activation");
        var state=handover.activate(actor,session,workspace,request);
        if (startInitial) {
            var start=state.activatedAt();
            terms.saveAndFlush(new SubscriptionTerm(workspace,initial.getOfferId(),initial.getOfferName(),"INITIAL",workspace,start,end(start,initial.getPeriod())));
            event(workspace,actor,"INITIAL_SUBSCRIPTION_STARTED",workspace,Map.of("startsAt",start,"expiresAt",end(start,initial.getPeriod())));
            event(workspace,actor,"REVENUE_RECOGNIZED",workspace,Map.of(
                    "source","PLATFORM_ALLOCATION","offerId",initial.getOfferId(),"offerVersion",initial.getOfferVersion(),
                    "period",initial.getPeriod(),"amount",initial.getAmount(),"currency",initial.getCurrency(),"taxTreatment",initial.getTaxTreatment()));
        }
        return state;
    }
    @Transactional(readOnly=true)
    public PlanOfferPage offers(UUID actor,UUID session,int page,int size) {
        UUID workspace=ownAdmin(actor,session).workspaceId(); handover.planWorkspace(actor,session,workspace,false);
        var result=offers.search("",null,true,page(page,size).withSort(org.springframework.data.domain.Sort.by("name","id")));
        return new PlanOfferPage(result.getContent().stream().map(PlanOfferMapper::response).toList(),page,size,result.getTotalElements(),result.getTotalPages());
    }
    @Transactional(readOnly=true)
    public Current current(UUID actor,UUID session) {
        UUID workspace=ownAdmin(actor,session).workspaceId(); var state=handover.planWorkspace(actor,session,workspace,false);
        var initial=allocations.findById(workspace).map(this::allocation).orElse(null);
        var entitled=entitlement(workspace,clock.instant());
        Instant until=entitled.validUntil();
        if (entitled.planType()==PlanType.SUBSCRIPTION) until=terms.findFirstByWorkspaceIdOrderByExpiresAtDesc(workspace).orElseThrow().getExpiresAt();
        boolean active=state.activatedAt()!=null, subscription=active && entitled.planType()==PlanType.SUBSCRIPTION;
        return new Current(workspace,active?"ACTIVE":"AWAITING_ACTIVATION",entitled.planType(),state.activatedAt(),entitled.validFrom(),until,
                subscription,subscription,active && gateway.enabled(),gateway.enabled(),initial);
    }
    public Purchase purchase(UUID actor,UUID session,SubscriptionRequests.Purchase request,String clientIp) {
        UUID workspace=ownAdmin(actor,session).workspaceId();
        if (handover.planWorkspace(actor,session,workspace,true).activatedAt()==null) throw conflict("Activate the approved enterprise before purchasing");
        var existing=purchases.findByWorkspaceIdAndRequestId(workspace,request.requestId());
        if (existing.isPresent()) {
            var p=existing.get();
            if (!p.getOfferId().equals(request.offerId()) || p.getOfferVersion()!=request.offerVersion() || p.getPeriod()!=request.period())
                throw conflict("Request ID already belongs to a different quote");
            return purchase(p);
        }
        var offer=offer(request.offerId(),request.offerVersion());
        if (offer.getPlanType()!=PlanType.SUBSCRIPTION || !offer.getCurrency().equals("VND")) throw bad("VNPay checkout requires a VND Subscription offer");
        var amount=request.period()==BillingPeriod.MONTH?offer.getMonthlyPrice():offer.getAnnualPrice();
        var id=UUID.randomUUID(); var created=clock.instant(); var expires=created.plus(Duration.ofMinutes(15));
        String url=gateway.checkoutUrl(new Checkout(id.toString().replace("-",""),amount,created,expires,clientIp));
        var p=new PlanPurchase(id,workspace,actor,request.requestId(),offer,request.period(),amount,gateway.merchantCode(),created,expires,url);
        purchases.saveAndFlush(p); event(workspace,actor,"PURCHASE_CREATED",id,paymentDetails(p)); return purchase(p);
    }
    @Transactional(readOnly=true)
    public Purchase purchase(UUID actor,UUID session,UUID id) { return purchase(find(id,ownAdmin(actor,session).workspaceId())); }
    @Transactional(readOnly=true)
    public Purchases purchases(UUID actor,UUID session,int page,int size) {
        var result=purchases.findByWorkspaceIdOrderByCreatedAtDescIdDesc(ownAdmin(actor,session).workspaceId(),page(page,size));
        return new Purchases(result.getContent().stream().map(this::purchase).toList(),page,size,result.getTotalElements(),result.getTotalPages());
    }
    public Ipn notifyPayment(Map<String,List<String>> parameters) {
        VerifiedPayment verified;
        try { verified=gateway.verify(parameters); }
        catch (ResponseStatusException e) { return e.getStatusCode().value()==503?ipn("99"):ipn("97"); }
        return apply(verified,null);
    }
    public PaymentReturn paymentReturn(Map<String,List<String>> parameters) {
        var verified=gateway.verify(parameters);
        // Return and IPN authenticate the same signed result and share one atomic effect.
        var result=apply(verified,null);
        switch (result.code()) {
            case "00", "02" -> { }
            case "01" -> throw missing("Purchase not found");
            case "04", "97" -> throw bad("Payment does not match the stored quote");
            default -> throw conflict("Verified payment conflicts with the stored purchase");
        }
        var p=purchases.findByReference(verified.reference()).orElseThrow(()->missing("Purchase not found"));
        return new PaymentReturn(p.getId(),p.getStatus(),p.getStatus().equals("PAID"));
    }
    @Transactional(propagation=Propagation.NOT_SUPPORTED)
    public Purchase reconcile(UUID actor,UUID session,UUID id,String serverIp) {
        UUID workspace=ownAdmin(actor,session).workspaceId(); var p=find(id,workspace);
        if (!p.getStatus().equals("PENDING")) return purchase(p);
        // The provider call runs without a database lock/transaction. Apply its verified result atomically afterwards.
        var verified=gateway.query(p.getReference(),p.getCreatedAt(),serverIp);
        return transactions.execute(status->{
            Ipn result=apply(verified,actor);
            if (!(result.code().equals("00") || result.code().equals("02"))) throw conflict("Verified query conflicts with the stored purchase");
            return purchase(find(id,workspace));
        });
    }
    @Transactional(readOnly=true)
    public Entitlement entitlement(UUID workspace,Instant at) {
        if (at==null) throw bad("Entitlement time required");
        var valid=terms.validAt(workspace,at);
        if (valid.size()>1) throw conflict("Overlapping Subscription validity requires reconciliation");
        return valid.isEmpty()?new Entitlement(workspace,PlanType.FREE,null,null)
                :new Entitlement(workspace,PlanType.SUBSCRIPTION,valid.getFirst().getStartsAt(),valid.getFirst().getExpiresAt());
    }
    private Ipn apply(VerifiedPayment verified,UUID actor) {
        var found=purchases.lockByReference(verified.reference()); if (found.isEmpty()) return ipn("01");
        var p=found.get();
        if (!p.getMerchantCode().equals(gateway.merchantCode())) return ipn("97");
        if (!matches(p,verified)) return ipn("04");
        if (!p.getStatus().equals("PENDING")) {
            boolean same=p.getStatus().equals("PAID")?verified.successful() && Objects.equals(p.getProviderTransactionNo(),verified.transactionNo()):!verified.successful() && !verified.pending();
            return ipn(same?"02":"99");
        }
        var state=handover.lockForVerifiedPayment(p.getWorkspaceId());
        if (state.activatedAt()==null) return ipn("99");
        if (verified.successful()) {
            if (purchases.existsByMerchantCodeAndProviderTransactionNoAndIdNot(p.getMerchantCode(),verified.transactionNo(),p.getId())) return ipn("99");
            if (verified.paidAt().isBefore(p.getCreatedAt().minusSeconds(60)) || verified.paidAt().isAfter(p.getCheckoutExpiresAt().plusSeconds(60))) return ipn("99");
            Instant now=clock.instant();
            Instant start=terms.findFirstByWorkspaceIdOrderByExpiresAtDesc(p.getWorkspaceId()).map(SubscriptionTerm::getExpiresAt).filter(t->t.isAfter(now)).orElse(now);
            Instant expiry=end(start,p.getPeriod());
            terms.saveAndFlush(new SubscriptionTerm(p.getWorkspaceId(),p.getOfferId(),p.getOfferName(),"VNPAY",p.getId(),start,expiry));
            p.confirm(verified.transactionNo(),verified.responseCode(),verified.transactionStatus(),verified.paidAt(),start,expiry);
        } else p.unsuccessful(verified.pending()?"PENDING":verified.responseCode().equals("24")?"CANCELLED":"FAILED",verified.responseCode(),verified.transactionStatus());
        purchases.saveAndFlush(p); event(p.getWorkspaceId(),actor,verified.successful()?"PAID_ENTITLEMENT_APPLIED":"PAYMENT_STATUS_RECORDED",p.getId(),paymentDetails(p));
        if (verified.successful())
            event(p.getWorkspaceId(),actor,"REVENUE_RECOGNIZED",p.getId(),Map.of(
                    "source","VNPAY","offerId",p.getOfferId(),"offerVersion",p.getOfferVersion(),
                    "period",p.getPeriod(),"amount",p.getAmount(),"currency",p.getCurrency(),"taxTreatment",p.getTaxTreatment()));
        return ipn("00");
    }
    private boolean matches(PlanPurchase p,VerifiedPayment v) {
        return p.getMerchantCode().equals(gateway.merchantCode()) && p.getCurrency().equals("VND") && p.getAmount().multiply(BigDecimal.valueOf(100)).compareTo(BigDecimal.valueOf(v.amountHundredths()))==0
                && v.orderInfo().equals("FraudGuard subscription "+p.getReference());
    }
    private PlanOffer offer(UUID id,long version) {
        var offer=offers.findForUpdate(id).orElseThrow(()->missing("Offer not found"));
        if (!offer.isAvailable() || offer.getVersion()!=version) throw conflict("Offer changed or retired; refresh the catalogue"); return offer;
    }
    private SessionResponse account(UUID actor,UUID session) { var a=auth.resolveSession(actor,session); if (a.mustChangePassword()) throw forbidden(); return a; }
    private SessionResponse ownAdmin(UUID actor,UUID session) { var a=account(actor,session); if (a.role()!=Role.SME_ADMIN || a.workspaceId()==null) throw forbidden(); return a; }
    private PlanPurchase find(UUID id,UUID workspace) { return purchases.findByIdAndWorkspaceId(id,workspace).orElseThrow(()->missing("Purchase not found")); }
    private Instant end(Instant start,BillingPeriod period) { var local=start.atZone(ZONE); return (period==BillingPeriod.MONTH?local.plusMonths(1):local.plusYears(1)).toInstant(); }
    private Allocation allocation(InitialPlanAllocation a) { return new Allocation(a.getWorkspaceId(),a.getVersion(),a.getOfferId(),a.getOfferName(),a.getPlanType(),a.getPeriod(),a.getAllocatedBy(),a.getAllocatedAt()); }
    private Purchase purchase(PlanPurchase p) { return new Purchase(p.getId(),p.getRequestId(),p.getOfferId(),p.getOfferName(),p.getOfferVersion(),p.getPeriod(),p.getAmount(),p.getCurrency(),p.getTaxTreatment(),p.getStatus(),p.getCreatedAt(),p.getCheckoutExpiresAt(),p.getCheckoutUrl(),p.getProviderTransactionNo(),p.getPaidAt(),p.getAppliedFrom(),p.getAppliedUntil()); }
    private Map<String,Object> paymentDetails(PlanPurchase p) { return Map.of("offerId",p.getOfferId(),"offerVersion",p.getOfferVersion(),"period",p.getPeriod(),"amount",p.getAmount(),"currency",p.getCurrency(),"status",p.getStatus()); }
    private void event(UUID workspace,UUID actor,String action,UUID reference,Object details) {
        try { events.save(new SubscriptionEvent(workspace,actor,action,reference,json.writeValueAsString(details),clock.instant()));audit.record(workspace,actor,action,reference); }
        catch (JsonProcessingException e) { throw new IllegalStateException("Subscription history could not be saved",e); }
    }
    private PageRequest page(int page,int size) { if (page<0 || size<1 || size>100 || (long)page*size>Integer.MAX_VALUE) throw bad("Invalid pagination"); return PageRequest.of(page,size); }
    private Ipn ipn(String code) { return new Ipn(code,switch(code) {case "00"->"Confirm Success";case "01"->"Order not Found";case "02"->"Order already confirmed";case "04"->"Invalid Amount";case "97"->"Invalid Checksum";default->"Unknown error";}); }
    private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
    private ResponseStatusException conflict(String message) { return new ResponseStatusException(HttpStatus.CONFLICT,message); }
    private ResponseStatusException missing(String message) { return new ResponseStatusException(HttpStatus.NOT_FOUND,message); }
    private ResponseStatusException forbidden() { return new ResponseStatusException(HttpStatus.FORBIDDEN,"Own-enterprise SME Admin access required"); }
}
