package com.fraudguard.integration.storage.service.impl;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fraudguard.integration.storage.service.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.Flow;
import java.util.stream.Collectors;

@Service
public class CloudinaryFileStorage implements ProtectedFileStorage {
    private final PayloadProtector protector;
    private final ObjectMapper json;
    private final Clock clock;
    private final boolean enabled;
    private final String cloud, apiKey, secret, folder;
    private final Duration timeout;
    private final HttpClient client;

    @Autowired
    public CloudinaryFileStorage(PayloadProtector protector, ObjectMapper json, Clock clock,
            @Value("${storage.cloudinary.enabled:false}") boolean enabled,
            @Value("${storage.cloudinary.cloud-name:}") String cloud,
            @Value("${storage.cloudinary.api-key:}") String apiKey,
            @Value("${storage.cloudinary.api-secret:}") String secret,
            @Value("${storage.cloudinary.folder:fraudguard-local}") String folder,
            @Value("${storage.cloudinary.timeout-ms:15000}") int timeoutMs) {
        this(protector, json, clock, enabled, cloud, apiKey, secret, folder, timeoutMs,
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5))
                        .followRedirects(HttpClient.Redirect.NEVER).build());
    }

    CloudinaryFileStorage(PayloadProtector protector, ObjectMapper json, Clock clock,
            boolean enabled, String cloud, String apiKey, String secret, String folder,
            int timeoutMs, HttpClient client) {
        if (timeoutMs < 100 || timeoutMs > 30000)
            throw new IllegalArgumentException("Cloudinary timeout must be 100-30000 ms");
        if (enabled && (!cloud.matches("[A-Za-z0-9_-]{1,100}")
                || !apiKey.matches("[0-9]{1,40}") || !secret.matches("[A-Za-z0-9_-]{8,200}")
                || !folder.matches("[A-Za-z0-9_-]{1,80}")))
            throw new IllegalArgumentException("Configure Cloudinary cloud name, API key, API secret and folder");
        this.protector = protector;
        this.json = json;
        this.clock = clock;
        this.enabled = enabled;
        this.cloud = cloud;
        this.apiKey = apiKey;
        this.secret = secret;
        this.folder = folder;
        this.timeout = Duration.ofMillis(timeoutMs);
        this.client = client;
    }

    public String store(String context, byte[] content) {
        if (content == null || content.length == 0 || content.length > DocumentFiles.MAX_BYTES)
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid file size");
        String encrypted = protector.encrypt(context, Base64.getEncoder().encodeToString(content));
        if (!enabled) return encrypted;
        String publicId = folder + "/" + UUID.randomUUID() + ".txt";
        var params = new TreeMap<String, String>();
        params.put("public_id", publicId);
        params.put("overwrite", "false");
        params.put("type", "authenticated");
        sign(params);
        params.put("file", "data:application/octet-stream;base64,"
                + Base64.getEncoder().encodeToString(encrypted.getBytes(StandardCharsets.UTF_8)));
        // shortcut: a failed DB commit can orphan this encrypted asset; add reconciliation before production.
        byte[] response = exchange("raw/upload", params, 16384);
        try {
            var result = json.readTree(response);
            String asset = result.path("asset_id").asText();
            if (!asset.matches("[A-Za-z0-9_-]{1,128}")
                    || !publicId.equals(result.path("public_id").asText())
                    || !"raw".equals(result.path("resource_type").asText())
                    || !"authenticated".equals(result.path("type").asText()))
                throw unavailable();
            return "cloudinary:" + cloud + ":" + asset;
        } catch (IOException | NullPointerException invalid) {
            throw unavailable();
        }
    }

    public byte[] read(String context, String reference) {
        String encrypted = reference;
        if (reference.startsWith("cloudinary:")) {
            String[] parts = reference.split(":", -1);
            if (!enabled || parts.length != 3 || !cloud.equals(parts[1])
                    || !parts[2].matches("[A-Za-z0-9_-]{1,128}")) throw unavailable();
            var params = new TreeMap<String, String>();
            params.put("asset_id", parts[2]);
            params.put("expires_at", Long.toString(clock.instant().plusSeconds(60).getEpochSecond()));
            sign(params);
            encrypted = new String(exchange("asset/download", params, 4 * 1024 * 1024), StandardCharsets.UTF_8);
        }
        byte[] bytes = Base64.getDecoder().decode(protector.decrypt(context, encrypted));
        if (bytes.length == 0 || bytes.length > DocumentFiles.MAX_BYTES) throw unavailable();
        return bytes;
    }

    private void sign(TreeMap<String, String> params) {
        params.put("timestamp", Long.toString(clock.instant().getEpochSecond()));
        String canonical = params.entrySet().stream()
                .map(e -> e.getKey() + "=" + e.getValue()).collect(Collectors.joining("&"));
        try {
            params.put("signature", HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                    .digest((canonical + secret).getBytes(StandardCharsets.UTF_8))));
        } catch (java.security.NoSuchAlgorithmException impossible) {
            throw new IllegalStateException("SHA-256 unavailable");
        }
        params.put("api_key", apiKey);
    }

    private byte[] exchange(String path, Map<String, String> params, int limit) {
        String body = params.entrySet().stream()
                .map(e -> encode(e.getKey()) + "=" + encode(e.getValue())).collect(Collectors.joining("&"));
        var request = HttpRequest.newBuilder(URI.create("https://api.cloudinary.com/v1_1/" + cloud + "/" + path))
                .timeout(timeout).header("Content-Type", "application/x-www-form-urlencoded")
                .POST(HttpRequest.BodyPublishers.ofString(body)).build();
        CompletableFuture<HttpResponse<byte[]>> pending = null;
        try {
            pending = client.sendAsync(request, info -> new LimitedBody(limit));
            var response = pending.get(timeout.toMillis(), TimeUnit.MILLISECONDS);
            if (response.statusCode() != 200) throw unavailable();
            return response.body();
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw unavailable();
        } catch (Exception failure) {
            // Provider errors and signed requests must never enter API errors or logs.
            throw unavailable();
        } finally {
            if (pending != null && !pending.isDone()) pending.cancel(true);
        }
    }

    private String encode(String value) {
        return URLEncoder.encode(value, StandardCharsets.UTF_8);
    }

    private ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Protected file storage unavailable");
    }

    private static final class LimitedBody implements HttpResponse.BodySubscriber<byte[]> {
        private final int limit;
        private final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        private final CompletableFuture<byte[]> result = new CompletableFuture<>();
        private Flow.Subscription subscription;
        LimitedBody(int limit) { this.limit = limit; }
        public CompletionStage<byte[]> getBody() { return result; }
        public void onSubscribe(Flow.Subscription subscription) {
            this.subscription = subscription;
            subscription.request(1);
        }
        public void onNext(List<ByteBuffer> chunks) {
            for (var chunk : chunks) {
                if (chunk.remaining() > limit - bytes.size()) {
                    subscription.cancel();
                    result.completeExceptionally(new IOException("Storage response exceeds limit"));
                    return;
                }
                byte[] part = new byte[chunk.remaining()];
                chunk.get(part);
                bytes.writeBytes(part);
            }
            subscription.request(1);
        }
        public void onError(Throwable error) { result.completeExceptionally(error); }
        public void onComplete() { result.complete(bytes.toByteArray()); }
    }
}
