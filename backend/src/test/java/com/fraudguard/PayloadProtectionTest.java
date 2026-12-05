package com.fraudguard;

import static org.assertj.core.api.Assertions.*;

import com.fraudguard.integration.storage.service.impl.AesPayloadProtector;

import org.junit.jupiter.api.Test;

class PayloadProtectionTest {
    private final String key = "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
    private final String identity = "AQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQE=";

    @Test
    void encryptionIsRandomAuthenticatedAndBoundToTheTenantAndObject() {
        var p = new AesPayloadProtector(key, identity);
        String a = p.encrypt("tenant:object", "SYNTHETIC-SECRET"),
                b = p.encrypt("tenant:object", "SYNTHETIC-SECRET");
        assertThat(a).isNotEqualTo(b).doesNotContain("SYNTHETIC-SECRET");
        assertThat(p.decrypt("tenant:object", a)).isEqualTo("SYNTHETIC-SECRET");
        assertThatThrownBy(() -> p.decrypt("other:object", a))
                .isInstanceOf(IllegalStateException.class);
        String tampered = a.substring(0, a.length() - 3) + "AAA";
        assertThatThrownBy(() -> p.decrypt("tenant:object", tampered))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void identityIsStableWithinWorkspaceAndDoesNotExposeLowEntropyIds() {
        var p = new AesPayloadProtector(key, identity);
        assertThat(p.identity("workspace", "123"))
                .isEqualTo(p.identity("workspace", "123"))
                .isNotEqualTo(p.identity("other", "123"))
                .hasSize(64);
    }

    @Test
    void absentOrInvalidKeysFailClosed() {
        var p = new AesPayloadProtector("", "");
        assertThatThrownBy(() -> p.encrypt("c", "value")).hasMessageContaining("503");
        assertThatThrownBy(() -> p.identity("c", "id")).hasMessageContaining("503");
        assertThatThrownBy(() -> new AesPayloadProtector("bad", identity))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
