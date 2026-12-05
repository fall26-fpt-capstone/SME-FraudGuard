package com.fraudguard.integration.payment.config;
import org.springframework.context.annotation.*;
import java.net.http.HttpClient;
import java.time.Duration;

@Configuration
public class VnpayHttpConfig {
    @Bean("vnpayHttpClient") HttpClient client() {
        return HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).followRedirects(HttpClient.Redirect.NEVER).build();
    }
}
