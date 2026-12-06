package com.fraudguard.integration.ai.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fraudguard.integration.ai.service.AiClassifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.*;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;

@Service
public class HttpAiClassifier implements AiClassifier {
    private final ObjectMapper json;
    private final boolean configured;
    private final URI base;
    private final String token;
    private final Duration timeout;
    private final HttpClient client;

    public HttpAiClassifier(ObjectMapper json,
            @Value("${ai.configured:false}") boolean configured,
            @Value("${ai.url:http://127.0.0.1:8090}") String url,
            @Value("${ai.token:}") String token,
            @Value("${ai.timeout-ms:3000}") int timeoutMs) {
        this.json = json;
        this.configured = configured;
        this.base = URI.create(url);
        this.token = token;
        if (timeoutMs < 100 || timeoutMs > 30000)
            throw new IllegalArgumentException("AI timeout must be 100-30000 ms");
        if (configured && (token == null || !token.matches("[!-~]{32,}")
                || base.getHost() == null || base.getUserInfo() != null
                || base.getQuery() != null || base.getFragment() != null
                || !Set.of("http", "https").contains(base.getScheme())
                || !(base.getPath().isEmpty() || base.getPath().equals("/"))))
            throw new IllegalArgumentException("Configure an AI origin and a token of at least 32 characters");
        timeout = Duration.ofMillis(timeoutMs);
        client = HttpClient.newBuilder().connectTimeout(timeout)
                .followRedirects(HttpClient.Redirect.NEVER).build();
    }

    public Connection connection() {
        if (!configured) return new Connection(false, false, null);
        var response = exchange("/health", null);
        String version = response.map(this::version).orElse(null);
        boolean available = version != null
                && response.get().path("status").asText().equals("READY");
        return new Connection(true, available, available ? version : null);
    }

    public Optional<Result> classify(Map<String, Object> normalized) {
        if (!configured) return Optional.empty();
        try {
            Object encoded = normalized.get("power_window");
            Object demand = normalized.get("power_demand");
            Object position = normalized.get("power_index");
            if (!(encoded instanceof String text) || text.length() > 2000
                    || !(demand instanceof Number) || !(position instanceof Number))
                return Optional.empty();
            JsonNode window = json.readTree(text);
            double index = ((Number) position).doubleValue();
            double value = ((Number) demand).doubleValue();
            if (!window.isArray() || window.size() != 16 || index != Math.rint(index)
                    || index < 0 || index >= 16 || !Double.isFinite(value))
                return Optional.empty();
            for (var point : window)
                if (!point.isNumber() || !Double.isFinite(point.doubleValue())) return Optional.empty();
            if (Double.compare(window.get((int) index).doubleValue(), value) != 0)
                return Optional.empty();
            var response = exchange("/classify", json.writeValueAsString(
                    Map.of("window", window, "index", (int) index)));
            if (response.isEmpty()) return Optional.empty();
            var result = response.get();
            String version = version(result);
            String label = result.path("classification").asText();
            if (version == null || !Set.of("NORMAL", "ANOMALY").contains(label)) return Optional.empty();
            return Optional.of(new Result(label.equals("ANOMALY"), version));
        } catch (Exception invalidInput) {
            return Optional.empty();
        }
    }

    private String version(JsonNode response) {
        var value = response.get("modelVersion");
        return value != null && value.isTextual() && !value.asText().isBlank()
                && value.asText().length() <= 100 ? value.asText() : null;
    }

    private Optional<JsonNode> exchange(String path, String body) {
        CompletableFuture<HttpResponse<String>> pending = null;
        try {
            var request = HttpRequest.newBuilder(base.resolve(path)).timeout(timeout)
                    .header("Authorization", "Bearer " + token).header("Accept", "application/json");
            if (body == null) request.GET();
            else request.header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body));
            pending = client.sendAsync(request.build(), info -> new LimitedBody());
            var response = pending.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
            if (response.statusCode() != 200) return Optional.empty();
            var node = json.readTree(response.body());
            return node != null && node.isObject() ? Optional.of(node) : Optional.empty();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            return Optional.empty();
        } catch (Exception unavailable) {
            return Optional.empty();
        } finally {
            if (pending != null && !pending.isDone()) pending.cancel(true);
        }
    }

    private static final class LimitedBody implements HttpResponse.BodySubscriber<String> {
        private final HttpResponse.BodySubscriber<String> delegate =
                HttpResponse.BodySubscribers.ofString(StandardCharsets.UTF_8);
        private Flow.Subscription subscription;
        private long received;

        public CompletionStage<String> getBody() { return delegate.getBody(); }
        public void onSubscribe(Flow.Subscription subscription) {
            this.subscription = subscription;
            delegate.onSubscribe(subscription);
        }
        public void onNext(List<ByteBuffer> buffers) {
            received += buffers.stream().mapToLong(ByteBuffer::remaining).sum();
            if (received > 4096) {
                subscription.cancel();
                delegate.onError(new IOException("AI response exceeds 4096 bytes"));
            } else delegate.onNext(buffers);
        }
        public void onError(Throwable error) { delegate.onError(error); }
        public void onComplete() { delegate.onComplete(); }
    }
}
