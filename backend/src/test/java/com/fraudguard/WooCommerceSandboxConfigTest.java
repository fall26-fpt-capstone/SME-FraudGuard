package com.fraudguard;

import com.fraudguard.ingestion.config.WooCommerceSandboxConfig;
import com.fraudguard.ingestion.service.WooCommerceWebhookService;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import static org.assertj.core.api.Assertions.assertThat;

class WooCommerceSandboxConfigTest {
    @Test void sandboxIsAbsentUnlessExplicitlyEnabledInLocalOnly() {
        var context = new ApplicationContextRunner().withUserConfiguration(WooCommerceSandboxConfig.class);
        context.withPropertyValues("spring.profiles.active=local").run(c -> assertThat(c).doesNotHaveBean(WooCommerceWebhookService.class));
        for (String profiles : new String[]{"production", "prod", "local,production", "local,prod"}) {
            context.withPropertyValues("spring.profiles.active=" + profiles, "sandbox.woocommerce.enabled=true")
                    .run(c -> assertThat(c).doesNotHaveBean(WooCommerceWebhookService.class));
        }
    }
}
