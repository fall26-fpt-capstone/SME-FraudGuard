package com.fraudguard;

import static org.assertj.core.api.Assertions.*;

import com.fraudguard.common.config.OperationalTelemetryFilter;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.*;

import java.time.*;

class OperationalTelemetryTest {
    @Test
    void boundsMemoryAndNeverRetainsRequestContentOrPaths() throws Exception {
        Instant now = Instant.parse("2026-12-06T00:00:00Z");
        var telemetry = new OperationalTelemetryFilter(Clock.fixed(now, ZoneOffset.UTC));
        for (int i = 0; i < 1005; i++) {
            var req =
                    new MockHttpServletRequest("POST", "/api/v1/ingestion/webhooks?secret=PRIVATE");
            req.setContent("PRIVATE".getBytes());
            var response = new MockHttpServletResponse();
            telemetry.doFilter(
                    req,
                    response,
                    (a, b) -> ((jakarta.servlet.http.HttpServletResponse) b).setStatus(503));
            assertThat(response.getHeader("X-Request-ID")).isNotBlank();
        }
        var failures = telemetry.failures(now, now.plusSeconds(1));
        assertThat(failures).hasSize(1000);
        assertThat(failures.toString()).doesNotContain("PRIVATE", "webhooks");
        assertThat(telemetry.failures(now.minusSeconds(1), now)).isEmpty();
    }
}
