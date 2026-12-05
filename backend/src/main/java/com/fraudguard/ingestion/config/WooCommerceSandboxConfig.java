package com.fraudguard.ingestion.config;

import com.fraudguard.ingestion.service.impl.WooCommerceWebhookServiceImpl;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.*;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@Profile("local & !prod & !production")
@ConditionalOnProperty(name = "sandbox.woocommerce.enabled", havingValue = "true")
@Import(WooCommerceWebhookServiceImpl.class)
public class WooCommerceSandboxConfig {
    @Bean @Order(1)
    SecurityFilterChain sandboxWebhookSecurity(HttpSecurity http) throws Exception {
        return http.securityMatcher("/api/v1/sandbox/webhooks/woocommerce/**")
                .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .csrf(c -> c.disable()).requestCache(c -> c.disable()).logout(c -> c.disable())
                .authorizeHttpRequests(a -> a.requestMatchers(HttpMethod.POST,
                        "/api/v1/sandbox/webhooks/woocommerce/*").permitAll().anyRequest().denyAll()).build();
    }
}
