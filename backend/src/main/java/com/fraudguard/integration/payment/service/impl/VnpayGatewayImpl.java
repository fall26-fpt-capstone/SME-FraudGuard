package com.fraudguard.integration.payment.service.impl;

import com.fasterxml.jackson.core.*;
import com.fasterxml.jackson.databind.*;
import com.fraudguard.integration.payment.dto.VnpayMessages.*;
import com.fraudguard.integration.payment.service.VnpayGateway;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.*;
import java.net.http.*;
import java.nio.charset.StandardCharsets;
import java.security.*;
import java.time.*;
import java.time.format.*;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class VnpayGatewayImpl implements VnpayGateway {
    private static final String PAY_URL="https://sandbox.vnpaytest.vn/paymentv2/vpcpay.html";
    private static final URI QUERY_URL=URI.create("https://sandbox.vnpaytest.vn/merchant_webapi/api/transaction");
    private static final ZoneId ZONE=ZoneId.of("Asia/Ho_Chi_Minh");
    private static final DateTimeFormatter DATE=DateTimeFormatter.ofPattern("uuuuMMddHHmmss").withResolverStyle(ResolverStyle.STRICT);
    private final boolean enabled;
    private final String merchant;
    private final byte[] secret;
    private final String returnUrl;
    private final Clock clock;
    private final ObjectMapper json=new ObjectMapper(JsonFactory.builder().enable(StreamReadFeature.STRICT_DUPLICATE_DETECTION).build());
    private final HttpClient http;

    public VnpayGatewayImpl(@Value("${payment.vnpay.enabled:false}") boolean enabled,
            @Value("${payment.vnpay.tmn-code:}") String merchant, @Value("${payment.vnpay.hash-secret:}") String secret,
            @Value("${payment.vnpay.return-url:}") String returnUrl, Clock clock, @Qualifier("vnpayHttpClient") HttpClient http) {
        this.enabled=enabled; this.merchant=merchant; this.secret=secret.getBytes(StandardCharsets.UTF_8); this.returnUrl=returnUrl; this.clock=clock;
        this.http=http;
        if (enabled) {
            URI uri;
            try { uri=URI.create(returnUrl); } catch (IllegalArgumentException e) { throw new IllegalArgumentException("Configure VNPAY_RETURN_URL"); }
            String host=uri.getHost()==null?"":uri.getHost();
            boolean local="http".equals(uri.getScheme()) && (Set.of("localhost","127.0.0.1","[::1]").contains(host)
                    || host.matches("[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.localhost"));
            if (!merchant.matches("[A-Za-z0-9]{8}") || secret.isBlank() || secret.length()>256 || uri.getHost()==null
                    || !("https".equals(uri.getScheme()) || local) || uri.getUserInfo()!=null || uri.getQuery()!=null || uri.getFragment()!=null)
                throw new IllegalArgumentException("Configure valid VNPay sandbox merchant credentials and a fixed Return URL");
        }
    }
    public boolean enabled() { return enabled; }
    public String merchantCode() { return merchant; }
    public String checkoutUrl(Checkout c) {
        requireEnabled();
        long amount;
        try { amount=c.amountVnd().multiply(BigDecimal.valueOf(100)).longValueExact(); }
        catch (ArithmeticException e) { throw bad("VNPay requires an exact VND amount"); }
        if (c.amountVnd().stripTrailingZeros().scale()>0 || amount<500000 || amount>999999999999L
                || !c.reference().matches("[A-Za-z0-9]{1,100}") || !c.expiresAt().isAfter(c.createdAt()))
            throw bad("VNPay sandbox supports whole VND amounts from 5,000 VND within gateway limits");
        ip(c.ipAddress());
        var fields=new TreeMap<String,String>();
        fields.put("vnp_Version","2.1.0"); fields.put("vnp_Command","pay"); fields.put("vnp_TmnCode",merchant);
        fields.put("vnp_Amount",Long.toString(amount)); fields.put("vnp_CurrCode","VND"); fields.put("vnp_TxnRef",c.reference());
        fields.put("vnp_OrderInfo",orderInfo(c.reference())); fields.put("vnp_OrderType","other"); fields.put("vnp_Locale","vn");
        fields.put("vnp_ReturnUrl",returnUrl); fields.put("vnp_IpAddr",c.ipAddress());
        fields.put("vnp_CreateDate",format(c.createdAt())); fields.put("vnp_ExpireDate",format(c.expiresAt()));
        String encoded=canonical(fields); return PAY_URL+"?"+encoded+"&vnp_SecureHash="+hash(encoded);
    }
    public VerifiedPayment verify(Map<String,List<String>> parameters) {
        requireEnabled();
        if (parameters==null || parameters.size()>32) throw invalid();
        var fields=new TreeMap<String,String>(); int total=0;
        for (var entry:parameters.entrySet()) {
            if (!entry.getKey().matches("vnp_[A-Za-z0-9_]{1,60}") || entry.getValue()==null || entry.getValue().size()!=1
                    || entry.getValue().getFirst()==null || entry.getValue().getFirst().length()>2048) throw invalid();
            String value=entry.getValue().getFirst(); total+=entry.getKey().length()+value.length();
            if (total>16384) throw invalid(); fields.put(entry.getKey(),value);
        }
        String signature=fields.remove("vnp_SecureHash"); fields.remove("vnp_SecureHashType");
        verifyHash(canonical(fields),signature);
        if (!merchant.equals(fields.get("vnp_TmnCode"))) throw invalid();
        return payment(fields);
    }
    public VerifiedPayment query(String reference, Instant createdAt, String ipAddress) {
        requireEnabled(); ip(ipAddress);
        var fields=new LinkedHashMap<String,String>();
        fields.put("vnp_RequestId",UUID.randomUUID().toString().replace("-","")); fields.put("vnp_Version","2.1.0");
        fields.put("vnp_Command","querydr"); fields.put("vnp_TmnCode",merchant); fields.put("vnp_TxnRef",reference);
        fields.put("vnp_TransactionDate",format(createdAt)); fields.put("vnp_CreateDate",format(clock.instant()));
        fields.put("vnp_IpAddr",ipAddress); fields.put("vnp_OrderInfo",orderInfo(reference));
        fields.put("vnp_SecureHash",hash(String.join("|",fields.values())));
        try {
            var request=HttpRequest.newBuilder(QUERY_URL).timeout(Duration.ofSeconds(8)).header("Content-Type","application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(fields))).build();
            var response=http.send(request,HttpResponse.BodyHandlers.ofInputStream());
            try (var stream=response.body()) {
                byte[] body=stream.readNBytes(65537);
                if (response.statusCode()!=200 || body.length>65536) throw providerError();
                JsonNode result=json.readTree(body);
                var verified=new TreeMap<String,String>();
                if (result==null || !result.isObject()) throw providerError();
                result.fields().forEachRemaining(e->{ if (!(e.getValue().isTextual() || e.getValue().isIntegralNumber())) throw providerError(); verified.put(e.getKey(),e.getValue().asText()); });
                String[] signed={"vnp_ResponseId","vnp_Command","vnp_ResponseCode","vnp_Message","vnp_TmnCode","vnp_TxnRef","vnp_Amount","vnp_BankCode","vnp_PayDate","vnp_TransactionNo","vnp_TransactionType","vnp_TransactionStatus","vnp_OrderInfo"};
                String checksum=Arrays.stream(signed).map(k->verified.getOrDefault(k,"")).collect(Collectors.joining("|"));
                String withPromotion=checksum+"|"+verified.getOrDefault("vnp_PromotionCode","")+"|"+verified.getOrDefault("vnp_PromotionAmount","");
                if (verified.containsKey("vnp_PromotionCode") || verified.containsKey("vnp_PromotionAmount")) verifyHash(withPromotion,verified.get("vnp_SecureHash"));
                else {
                    try { verifyHash(withPromotion,verified.get("vnp_SecureHash")); }
                    catch (ResponseStatusException e) { verifyHash(checksum,verified.get("vnp_SecureHash")); }
                }
                if (!merchant.equals(verified.get("vnp_TmnCode")) || !reference.equals(verified.get("vnp_TxnRef"))
                        || !"querydr".equals(verified.get("vnp_Command")) || !"00".equals(verified.get("vnp_ResponseCode"))
                        || !"01".equals(verified.get("vnp_TransactionType"))) throw providerError();
                return payment(verified);
            }
        } catch (InterruptedException e) { Thread.currentThread().interrupt(); throw providerError(); }
        catch (java.io.IOException e) { throw providerError(); }
        catch (ResponseStatusException e) { throw providerError(); }
    }
    private VerifiedPayment payment(Map<String,String> fields) {
        if (fields.containsKey("vnp_CurrCode") && !"VND".equals(fields.get("vnp_CurrCode"))) throw invalid();
        String reference=required(fields,"vnp_TxnRef","[A-Za-z0-9]{1,100}");
        long amount=Long.parseLong(required(fields,"vnp_Amount","[0-9]{1,12}"));
        String response=required(fields,"vnp_ResponseCode","[0-9]{2}");
        String status=required(fields,"vnp_TransactionStatus","[0-9]{2}");
        String transaction=required(fields,"vnp_TransactionNo","[0-9]{1,15}");
        String info=fields.get("vnp_OrderInfo"); if (info==null || info.isBlank() || info.length()>255) throw invalid();
        Instant paidAt=null; String date=fields.get("vnp_PayDate");
        if (date!=null && !date.isBlank()) {
            try { paidAt=LocalDateTime.parse(date,DATE).atZone(ZONE).toInstant(); }
            catch (DateTimeException e) { throw invalid(); }
        }
        if (response.equals("00") && status.equals("00") && (paidAt==null || Long.parseLong(transaction)==0)) throw invalid();
        return new VerifiedPayment(reference,amount,transaction,response,status,paidAt,info);
    }
    private String required(Map<String,String> fields,String key,String pattern) {
        String value=fields.get(key); if (value==null || !value.matches(pattern)) throw invalid(); return value;
    }
    private void verifyHash(String data,String supplied) {
        try {
            if (supplied==null || !supplied.matches("[0-9a-fA-F]{128}")
                    || !MessageDigest.isEqual(HexFormat.of().parseHex(hash(data)),HexFormat.of().parseHex(supplied))) throw invalid();
        } catch (IllegalArgumentException e) { throw invalid(); }
    }
    private String canonical(Map<String,String> fields) {
        return fields.entrySet().stream().filter(e->e.getValue()!=null && !e.getValue().isEmpty())
                .sorted(Map.Entry.comparingByKey()).map(e->encode(e.getKey())+"="+encode(e.getValue())).collect(Collectors.joining("&"));
    }
    private String hash(String value) {
        try {
            var mac=Mac.getInstance("HmacSHA512"); mac.init(new SecretKeySpec(secret,"HmacSHA512"));
            return HexFormat.of().formatHex(mac.doFinal(value.getBytes(StandardCharsets.UTF_8)));
        } catch (GeneralSecurityException e) { throw new IllegalStateException("Payment cryptography unavailable",e); }
    }
    private String encode(String value) { return URLEncoder.encode(value,StandardCharsets.UTF_8); }
    private String format(Instant value) { return DATE.format(value.atZone(ZONE)); }
    private String orderInfo(String reference) { return "FraudGuard subscription "+reference; }
    private void ip(String value) {
        if (value==null || value.length()>45 || !value.matches("[0-9a-fA-F:.]+")) throw bad("Expected a numeric client/server IP address");
    }
    private void requireEnabled() { if (!enabled) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,"VNPay sandbox is not configured"); }
    private ResponseStatusException invalid() { return new ResponseStatusException(HttpStatus.BAD_REQUEST,"Invalid VNPay notification"); }
    private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
    private ResponseStatusException providerError() { return new ResponseStatusException(HttpStatus.BAD_GATEWAY,"VNPay did not return a verified payment result"); }
}
