package com.fraudguard;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fraudguard.integration.ai.service.impl.HttpAiClassifier;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.*;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.atomic.AtomicInteger;
import static org.assertj.core.api.Assertions.*;

class HttpAiClassifierTest {
    private HttpServer server;
    private String response;
    private int status;
    private int delay;
    private final AtomicInteger requests = new AtomicInteger();
    private static final String TOKEN = "synthetic-test-token-with-32-characters";

    @BeforeEach void start() throws Exception {
        response = "{\"classification\":\"ANOMALY\",\"modelVersion\":\"pd-test-v1\"}";
        status = 200; delay = 0; requests.set(0);
        server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        server.createContext("/", exchange -> {
            requests.incrementAndGet();
            assertThat(exchange.getRequestHeaders().getFirst("Authorization")).isEqualTo("Bearer " + TOKEN);
            try { Thread.sleep(delay); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }
            byte[] bytes = response.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(status, bytes.length);
            try (var out = exchange.getResponseBody()) { out.write(bytes); }
        });
        server.start();
    }

    @AfterEach void stop() { server.stop(0); }

    private HttpAiClassifier adapter(int timeout) {
        return new HttpAiClassifier(new ObjectMapper(), true,
                "http://127.0.0.1:" + server.getAddress().getPort(), TOKEN, timeout);
    }

    private Map<String, Object> reading() {
        return Map.of("power_demand", 1000, "power_index", 15,
                "power_window", Collections.nCopies(16, 1000).toString());
    }

    @Test void classifiesAndChecksHealthWithoutExposingScores() {
        var adapter = adapter(2000);
        assertThat(adapter.classify(reading())).get().satisfies(result -> {
            assertThat(result.abnormal()).isTrue();
            assertThat(result.modelVersion()).isEqualTo("pd-test-v1");
        });
        response = "{\"status\":\"READY\",\"modelVersion\":\"pd-test-v1\"}";
        assertThat(adapter.connection().available()).isTrue();
    }

    @Test void malformedOrUnsuccessfulResponsesBecomeUnavailable() {
        var adapter = adapter(2000);
        for (String invalid : List.of("{}", "not-json", "[]", " ".repeat(4097),
                "{\"classification\":\"NORMAL\",\"modelVersion\":\"\"}",
                "{\"classification\":\"UNKNOWN\",\"modelVersion\":\"v1\"}")) {
            response = invalid;
            assertThat(adapter.classify(reading())).isEmpty();
        }
        response = "{\"classification\":\"NORMAL\",\"modelVersion\":\"v1\"}";
        status = 503;
        assertThat(adapter.classify(reading())).isEmpty();
        status = 302;
        assertThat(adapter.classify(reading())).isEmpty();
    }

    @Test void validatesWindowAndReadingBeforeSendingAnything() {
        var adapter = adapter(2000);
        assertThat(adapter.classify(Map.of("power_demand", 1000))).isEmpty();
        var wrong = new HashMap<>(reading());
        wrong.put("power_demand", 999);
        assertThat(adapter.classify(wrong)).isEmpty();
        wrong = new HashMap<>(reading());
        wrong.put("power_index", 0.5);
        assertThat(adapter.classify(wrong)).isEmpty();
        wrong.put("power_window", "[1,2]");
        assertThat(adapter.classify(wrong)).isEmpty();
        assertThat(requests.get()).isZero();
    }

    @Test void timeoutsAndConnectionFailuresBecomeUnavailable() {
        delay = 600;
        assertThat(adapter(100).classify(reading())).isEmpty();
        server.stop(0);
        assertThat(adapter(100).classify(reading())).isEmpty();
    }

    @Test void unconfiguredAdapterNeverCallsService() {
        var adapter = new HttpAiClassifier(new ObjectMapper(), false, "http://127.0.0.1:8090", "", 100);
        assertThat(adapter.classify(reading())).isEmpty();
        assertThat(adapter.connection().configured()).isFalse();
        assertThat(requests.get()).isZero();
    }
}
