package com.fraudguard;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fraudguard.integration.payment.dto.VnpayMessages.Checkout;
import com.fraudguard.integration.payment.service.impl.VnpayGatewayImpl;
import org.junit.jupiter.api.*;
import org.springframework.web.server.ResponseStatusException;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.*;
import java.math.BigDecimal;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.time.*;
import java.util.*;
import java.util.stream.Collectors;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class VnpayGatewayTest {
    private static final String SECRET="Synthetic-vnpay-secret-for-tests-only";
    private static final Instant NOW=Instant.parse("2026-01-31T03:00:00Z");
    private final HttpClient http=mock(HttpClient.class);
    private final VnpayGatewayImpl gateway=new VnpayGatewayImpl(true,"TEST0001",SECRET,
            "https://merchant.example.test/api/v1/payments/vnpay/return",Clock.fixed(NOW,ZoneOffset.UTC),http);
    private String hmac(String value) throws Exception {
        var mac=Mac.getInstance("HmacSHA512");mac.init(new SecretKeySpec(SECRET.getBytes(StandardCharsets.UTF_8),"HmacSHA512"));
        return HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
    }
    private String encoded(Map<String,String> fields) {
        return new TreeMap<>(fields).entrySet().stream().filter(e->!e.getValue().isEmpty())
                .map(e->URLEncoder.encode(e.getKey(),StandardCharsets.UTF_8)+"="+URLEncoder.encode(e.getValue(),StandardCharsets.UTF_8)).collect(Collectors.joining("&"));
    }
    private Map<String,List<String>> signed(Map<String,String> values) throws Exception {
        var result=new HashMap<String,List<String>>();values.forEach((k,v)->result.put(k,List.of(v)));
        result.put("vnp_SecureHash",List.of(hmac(encoded(values))));return result;
    }
    private Map<String,String> callback() {
        var p=new TreeMap<String,String>();p.put("vnp_TmnCode","TEST0001");p.put("vnp_TxnRef","purchase1");
        p.put("vnp_Amount","29900000");p.put("vnp_TransactionNo","1234567");p.put("vnp_ResponseCode","00");
        p.put("vnp_TransactionStatus","00");p.put("vnp_PayDate","20260131100000");p.put("vnp_OrderInfo","FraudGuard subscription purchase1");return p;
    }
    @Test void checkoutUsesSandboxExactVndAmountAndVietnamTimeWithCorrectSignature() throws Exception {
        String url=gateway.checkoutUrl(new Checkout("purchase1",new BigDecimal("299000.0000"),NOW,NOW.plusSeconds(900),"127.0.0.1"));
        var uri=URI.create(url);assertThat(uri.getHost()).isEqualTo("sandbox.vnpaytest.vn");
        String query=uri.getRawQuery();int cut=query.lastIndexOf("&vnp_SecureHash=");
        assertThat(query.substring(cut+16)).isEqualTo(hmac(query.substring(0,cut)));
        assertThat(query).contains("vnp_Amount=29900000","vnp_CreateDate=20260131100000","vnp_ExpireDate=20260131101500","vnp_CurrCode=VND");
        assertThat(query).doesNotContain(SECRET);
    }
    @Test void zeroFractionalTooSmallAndOverflowAmountsAreRejected() {
        for(String value:List.of("0","4999","5000.01","10000000000"))
            assertThatThrownBy(()->gateway.checkoutUrl(new Checkout("purchase1",new BigDecimal(value),NOW,NOW.plusSeconds(900),"127.0.0.1")))
                    .isInstanceOf(ResponseStatusException.class);
    }
    @Test void disabledProviderDoesNotGenerateFakeCheckoutOrAcceptCallbacks() {
        var disabled=new VnpayGatewayImpl(false,"","","",Clock.systemUTC(),http);
        assertThat(disabled.enabled()).isFalse();
        assertThatThrownBy(()->disabled.checkoutUrl(new Checkout("a",BigDecimal.TEN,NOW,NOW.plusSeconds(1),"127.0.0.1")))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("503");
        assertThatThrownBy(()->disabled.verify(Map.of())).isInstanceOf(ResponseStatusException.class).hasMessageContaining("503");
    }
    @Test void enabledProviderRejectsMissingCredentialsAndUnsafeReturnUrls() {
        for(String url:List.of("https://merchant.example.test/callback?next=x","https://user:pass@merchant.example.test/","http://merchant.example.test/","javascript:alert(1)"))
            assertThatThrownBy(()->new VnpayGatewayImpl(true,"TEST0001",SECRET,url,Clock.systemUTC(),http)).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(()->new VnpayGatewayImpl(true,"","","",Clock.systemUTC(),http)).isInstanceOf(IllegalArgumentException.class);
    }
    @Test void sandboxReturnSupportsTheEnterpriseLocalhostPortalWithoutAllowingLookalikeHosts() {
        for(String host:List.of("localhost","127.0.0.1","[::1]","miumartdemo.localhost")) {
            String returnUrl="http://"+host+":3000/fraud/plan-offers";
            var local=new VnpayGatewayImpl(true,"TEST0001",SECRET,returnUrl,Clock.fixed(NOW,ZoneOffset.UTC),http);
            assertThat(local.checkoutUrl(new Checkout("purchase1",new BigDecimal("299000"),NOW,NOW.plusSeconds(900),"127.0.0.1")))
                    .contains("vnp_ReturnUrl="+URLEncoder.encode(returnUrl,StandardCharsets.UTF_8));
        }
        for(String host:List.of("localhost.evil.test","shop.localhost.evil.test","notlocalhost","a.b.localhost","-shop.localhost"))
            assertThatThrownBy(()->new VnpayGatewayImpl(true,"TEST0001",SECRET,
                    "http://"+host+":3000/fraud/plan-offers",Clock.systemUTC(),http)).isInstanceOf(IllegalArgumentException.class);
    }
    @Test void verifiesSuccessAndRequiresBothSuccessCodes() throws Exception {
        var fields=callback();var verified=gateway.verify(signed(fields));assertThat(verified.successful()).isTrue();
        assertThat(verified.paidAt()).isEqualTo(NOW);assertThat(verified.amountHundredths()).isEqualTo(29900000);
        fields.put("vnp_TransactionStatus","02");assertThat(gateway.verify(signed(fields)).successful()).isFalse();
        fields.put("vnp_TransactionStatus","01");assertThat(gateway.verify(signed(fields)).pending()).isTrue();
    }
    @Test void rejectsTamperingDuplicateParametersWrongMerchantAndWrongCurrency() throws Exception {
        var p=signed(callback());p.put("vnp_Amount",List.of("1"));assertThatThrownBy(()->gateway.verify(p)).isInstanceOf(ResponseStatusException.class);
        var duplicate=signed(callback());duplicate.put("vnp_Amount",List.of("29900000","1"));
        assertThatThrownBy(()->gateway.verify(duplicate)).isInstanceOf(ResponseStatusException.class);
        for(String field:List.of("vnp_TmnCode","vnp_CurrCode")) {
            var fields=callback();fields.put(field,field.equals("vnp_TmnCode")?"OTHER001":"USD");
            var signed=signed(fields);assertThatThrownBy(()->gateway.verify(signed)).isInstanceOf(ResponseStatusException.class);
        }
    }
    @Test void rejectsInvalidSuccessDateTransactionAndOversizedInputs() throws Exception {
        for(var change:List.of(Map.entry("vnp_PayDate","20260230100000"),Map.entry("vnp_TransactionNo","0"),Map.entry("vnp_Amount","9".repeat(20)))) {
            var fields=callback();fields.put(change.getKey(),change.getValue());var p=signed(fields);
            assertThatThrownBy(()->gateway.verify(p)).isInstanceOf(ResponseStatusException.class);
        }
        var fields=callback();fields.put("vnp_OrderInfo","x".repeat(2049));var p=signed(fields);
        assertThatThrownBy(()->gateway.verify(p)).isInstanceOf(ResponseStatusException.class);
    }
    @SuppressWarnings("unchecked")
    private void queryResponse(Map<String,String> values,boolean promotion) throws Exception {
        var result=new LinkedHashMap<>(values);
        String[] names={"vnp_ResponseId","vnp_Command","vnp_ResponseCode","vnp_Message","vnp_TmnCode","vnp_TxnRef","vnp_Amount","vnp_BankCode","vnp_PayDate","vnp_TransactionNo","vnp_TransactionType","vnp_TransactionStatus","vnp_OrderInfo"};
        String data=Arrays.stream(names).map(k->result.getOrDefault(k,"")).collect(Collectors.joining("|"));
        if(promotion)data+="|"+result.getOrDefault("vnp_PromotionCode","")+"|"+result.getOrDefault("vnp_PromotionAmount","");
        result.put("vnp_SecureHash",hmac(data));
        var response=(HttpResponse<InputStream>)mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn(new ByteArrayInputStream(new ObjectMapper().writeValueAsBytes(result)));
        when(http.send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class))).thenReturn(response);
    }
    @Test void verifiesQueryResponseForBothDocumentedOptionalPromotionLayouts() throws Exception {
        for(boolean promotion:new boolean[]{false,true}) {
            var values=callback();values.put("vnp_ResponseId","response-id-123");values.put("vnp_Command","querydr");values.put("vnp_Message","Query Success");
            values.put("vnp_BankCode","NCB");values.put("vnp_TransactionType","01");
            if(promotion){values.put("vnp_PromotionCode","123");values.put("vnp_PromotionAmount","0");}
            queryResponse(values,promotion);
            assertThat(gateway.query("purchase1",NOW,"127.0.0.1").successful()).isTrue();
        }
    }
    @Test void queryRejectsRefundAndWrongReferencesEvenWithValidSignature() throws Exception {
        var values=callback();values.put("vnp_ResponseId","response-id-123");values.put("vnp_Command","querydr");values.put("vnp_Message","Query Success");
        values.put("vnp_BankCode","NCB");values.put("vnp_TransactionType","02");queryResponse(values,true);
        assertThatThrownBy(()->gateway.query("purchase1",NOW,"127.0.0.1")).isInstanceOf(ResponseStatusException.class);
        values.put("vnp_TransactionType","01");queryResponse(values,true);
        assertThatThrownBy(()->gateway.query("different",NOW,"127.0.0.1")).isInstanceOf(ResponseStatusException.class);
    }
    @SuppressWarnings("unchecked")
    @Test void unsignedProviderErrorFailsClosedWithoutFabricatingAPaymentResult() throws Exception {
        var response=(HttpResponse<InputStream>)mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn(new ByteArrayInputStream("{\"vnp_ResponseCode\":\"99\",\"vnp_Message\":\"Unexpected error\"}".getBytes(StandardCharsets.UTF_8)));
        when(http.send(any(HttpRequest.class),any(HttpResponse.BodyHandler.class))).thenReturn(response);
        assertThatThrownBy(()->gateway.query("purchase1",NOW,"127.0.0.1")).isInstanceOf(ResponseStatusException.class).hasMessageContaining("502");
    }
}
