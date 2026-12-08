package com.fraudguard.integration.storage.service.impl;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fraudguard.integration.storage.service.DocumentFiles;
import org.junit.jupiter.api.*;
import org.springframework.web.server.ResponseStatusException;
import java.net.URLDecoder;
import java.net.http.*;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.Flow;

class CloudinaryFileStorageTest {
    private static final String SECRET = "synthetic-cloudinary-secret";
    private static final Instant NOW = Instant.parse("2026-12-08T00:00:00Z");
    private final ObjectMapper json = new ObjectMapper();
    private final AesPayloadProtector protector = new AesPayloadProtector(
            "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=", "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=");
    private HttpClient client;
    private Map<String, String> form;
    private byte[] stored;
    private int status;
    private byte[] override;
    private String requestPath;

    @BeforeEach
    void transport() throws Exception {
        client = mock(HttpClient.class);
        status = 200;
        when(client.sendAsync(any(HttpRequest.class), any(HttpResponse.BodyHandler.class)))
                .thenAnswer(invocation -> {
                    HttpRequest request = invocation.getArgument(0);
                    assertThat(request.uri().getScheme()).isEqualTo("https");
                    assertThat(request.uri().getHost()).isEqualTo("api.cloudinary.com");
                    requestPath = request.uri().getPath();
                    var subscriber = HttpResponse.BodySubscribers.ofByteArray();
                    request.bodyPublisher().orElseThrow().subscribe(new Flow.Subscriber<ByteBuffer>() {
                        public void onSubscribe(Flow.Subscription s) { subscriber.onSubscribe(s); }
                        public void onNext(ByteBuffer bytes) { subscriber.onNext(List.of(bytes)); }
                        public void onError(Throwable error) { subscriber.onError(error); }
                        public void onComplete() { subscriber.onComplete(); }
                    });
                    String encoded = new String(subscriber.getBody().toCompletableFuture().join(), StandardCharsets.UTF_8);
                    form = new HashMap<>();
                    for (String part : encoded.split("&")) {
                        String[] pair = part.split("=", 2);
                        form.put(decode(pair[0]), decode(pair[1]));
                    }
                    byte[] responseBytes;
                    if (requestPath.endsWith("/upload")) {
                        stored = Base64.getDecoder().decode(form.get("file").split(",", 2)[1]);
                        responseBytes = json.writeValueAsBytes(Map.of("asset_id", "syntheticasset123",
                                "public_id", form.get("public_id"), "resource_type", "raw", "type", "authenticated",
                                "secure_url", "https://untrusted.invalid/ignored"));
                    } else responseBytes = stored;
                    if (override != null) responseBytes = override;
                    HttpResponse.BodyHandler<byte[]> handler = invocation.getArgument(1);
                    var body = handler.apply(mock(HttpResponse.ResponseInfo.class));
                    body.onSubscribe(new Flow.Subscription() {
                        public void request(long n) {}
                        public void cancel() {}
                    });
                    body.onNext(List.of(ByteBuffer.wrap(responseBytes)));
                    body.onComplete();
                    HttpResponse<byte[]> response = mock(HttpResponse.class);
                    when(response.statusCode()).thenReturn(status);
                    byte[] finalBytes = body.getBody().toCompletableFuture().join();
                    when(response.body()).thenReturn(finalBytes);
                    return CompletableFuture.completedFuture(response);
                });
    }

    CloudinaryFileStorage storage(boolean enabled) {
        return new CloudinaryFileStorage(protector, json, Clock.fixed(NOW, ZoneOffset.UTC),
                enabled, "synthetic-cloud", "123456", SECRET, "fraudguard-local", 100, client);
    }

    @Test
    void signedUploadContainsOnlyEncryptedContentAndDownloadRestoresTheOriginal() throws Exception {
        var storage = storage(true);
        byte[] original = "SYNTHETIC PRIVATE DOCUMENT".getBytes(StandardCharsets.UTF_8);
        String reference = storage.store("workspace-a:document-a", original);
        assertThat(reference).isEqualTo("cloudinary:synthetic-cloud:syntheticasset123");
        assertThat(requestPath).isEqualTo("/v1_1/synthetic-cloud/raw/upload");
        assertThat(new String(stored, StandardCharsets.UTF_8)).startsWith("v1.").doesNotContain("PRIVATE DOCUMENT");
        assertThat(form.get("type")).isEqualTo("authenticated");
        assertThat(form.get("overwrite")).isEqualTo("false");
        assertThat(form.get("public_id")).matches("fraudguard-local/[0-9a-f-]{36}\\.txt");
        assertThat(form.get("api_key")).isEqualTo("123456");
        String canonical = "overwrite=false&public_id=" + form.get("public_id")
                + "&timestamp=" + NOW.getEpochSecond() + "&type=authenticated" + SECRET;
        assertThat(form.get("signature")).isEqualTo(HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256").digest(canonical.getBytes(StandardCharsets.UTF_8))));
        assertThat(storage.read("workspace-a:document-a", reference)).isEqualTo(original);
        assertThat(requestPath).isEqualTo("/v1_1/synthetic-cloud/asset/download");
        assertThat(form.get("asset_id")).isEqualTo("syntheticasset123");
        assertThat(form.get("expires_at")).isEqualTo(Long.toString(NOW.plusSeconds(60).getEpochSecond()));
        assertThatThrownBy(() -> storage.read("workspace-b:document-b", reference))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void disabledStorageKeepsEncryptedFilesInlineAndCanReadThemAfterEnabling() {
        String reference = storage(false).store("tenant:object", new byte[] {1, 2, 3});
        assertThat(reference).startsWith("v1.");
        assertThat(storage(true).read("tenant:object", reference)).containsExactly(1, 2, 3);
        verifyNoInteractions(client);
        assertThatThrownBy(() -> storage(false).read("tenant:object", "cloudinary:synthetic-cloud:asset"))
                .isInstanceOf(ResponseStatusException.class);
    }

    @Test
    void providerErrorsMalformedOversizedAndRedirectResponsesFailWithoutLeakingDetails() {
        var storage = storage(true);
        for (int code : List.of(401, 429, 500, 302)) {
            status = code;
            assertUnavailable(() -> storage.store("tenant:object", new byte[] {1}));
        }
        status = 200;
        for (String invalid : List.of("not-json", "{}", "x".repeat(16385))) {
            override = invalid.getBytes(StandardCharsets.UTF_8);
            assertUnavailable(() -> storage.store("tenant:object", new byte[] {1}));
        }
        assertUnavailable(() -> storage.read("tenant:object", "cloudinary:other-cloud:asset"));
        assertUnavailable(() -> storage.read("tenant:object", "cloudinary:synthetic-cloud:https://bad.invalid"));
    }

    @Test
    void stalledProviderTimesOutAndMissingEncryptionFailsBeforeUpload() {
        doReturn(new CompletableFuture<>()).when(client)
                .sendAsync(any(HttpRequest.class), any(HttpResponse.BodyHandler.class));
        assertUnavailable(() -> storage(true).store("tenant:object", new byte[] {1}));
        var missing = new CloudinaryFileStorage(new AesPayloadProtector("", ""), json,
                Clock.systemUTC(), true, "synthetic-cloud", "123456", SECRET, "local", 100, client);
        clearInvocations(client);
        assertUnavailable(() -> missing.store("tenant:object", new byte[] {1}));
        verifyNoInteractions(client);
    }

    @Test
    void validatesFileNamesSizesAndConfiguration() {
        for (String name : List.of("../file.pdf", "bad\\file.pdf", "file.exe", "bad\nfile.pdf", "bad\u007ffile.pdf"))
            assertThatThrownBy(() -> DocumentFiles.validate(name, new byte[] {1}))
                    .isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> DocumentFiles.validate("file.txt", new byte[0]))
                .isInstanceOf(ResponseStatusException.class);
        assertThatThrownBy(() -> DocumentFiles.validate("file.pdf", new byte[DocumentFiles.MAX_BYTES + 1]))
                .isInstanceOf(ResponseStatusException.class);
        DocumentFiles.validate("file.PDF", new byte[] {1});
        assertThatThrownBy(() -> new CloudinaryFileStorage(protector, json, Clock.systemUTC(),
                true, "bad/cloud", "123456", SECRET, "local", 100, client))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new CloudinaryFileStorage(protector, json, Clock.systemUTC(),
                true, "cloud", "", "", "local", 100, client))
                .isInstanceOf(IllegalArgumentException.class);
    }

    private String decode(String value) { return URLDecoder.decode(value, StandardCharsets.UTF_8); }

    private void assertUnavailable(Runnable call) {
        assertThatThrownBy(call::run).isInstanceOfSatisfying(ResponseStatusException.class, error -> {
            assertThat(error.getStatusCode().value()).isEqualTo(503);
            assertThat(error.getReason()).doesNotContain(SECRET, "signature", "123456");
        });
    }
}
