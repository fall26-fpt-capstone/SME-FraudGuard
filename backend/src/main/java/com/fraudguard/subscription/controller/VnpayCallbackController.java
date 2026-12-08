package com.fraudguard.subscription.controller;

import com.fraudguard.subscription.dto.response.SubscriptionResponses.*;
import com.fraudguard.subscription.service.SubscriptionService;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.dao.DataAccessException;
import org.springframework.http.*;
import org.springframework.transaction.TransactionException;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController @RequestMapping("/api/v1/payments/vnpay") @Tag(name="VNPay sandbox callbacks")
public class VnpayCallbackController {
    private final SubscriptionService service;
    public VnpayCallbackController(SubscriptionService service) { this.service=service; }
    @GetMapping("/ipn")
    public ResponseEntity<Ipn> notify(@RequestParam MultiValueMap<String,String> parameters) {
        Ipn result;
        try { result=service.notifyPayment(parameters); }
        catch (DataAccessException | TransactionException e) { result=new Ipn("99","Unknown error"); }
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(result);
    }
    @GetMapping("/return")
    public ResponseEntity<PaymentReturn> paymentReturn(@RequestParam MultiValueMap<String,String> parameters) {
        try {
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.paymentReturn(parameters));
        } catch (DataAccessException | TransactionException e) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"Payment confirmation could not be saved; retry");
        }
    }
}
