package com.fraudguard;

import com.fraudguard.auth.controller.AccountSetupController;
import com.fraudguard.auth.entity.Account;
import com.fraudguard.auth.repository.*;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.service.impl.AccountProvisioningServiceImpl;
import com.fraudguard.integration.email.service.SetupMailSender;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.*;
import java.util.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class AccountSetupTest {
    private static final String TOKEN = "A".repeat(43);
    private static final Instant NOW = Instant.parse("2026-12-01T00:00:00Z");
    private final AccountRepository accounts = mock(AccountRepository.class);
    private final AuthSessionRepository sessions = mock(AuthSessionRepository.class);
    private final AccountEventRepository events = mock(AccountEventRepository.class);
    private final PasswordEncoder passwords = mock(PasswordEncoder.class);
    private MockMvc mvc;

    @BeforeEach void prepare() {
        var service = new AccountProvisioningServiceImpl(accounts, sessions, events, passwords,
                mock(SetupMailSender.class), Clock.fixed(NOW, ZoneOffset.UTC));
        mvc = MockMvcBuilders.standaloneSetup(new AccountSetupController(service)).build();
    }

    private Account invitation(String key, Instant expiry) throws Exception {
        var account = new Account("owner@" + key + ".fg", "old-hash", Role.SME_ADMIN, UUID.randomUUID(), key);
        ReflectionTestUtils.setField(account, "version", 0L);
        account.provision("Synthetic owner", "owner@example.test");
        String hash = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(TOKEN.getBytes(StandardCharsets.UTF_8)));
        account.issueSetup(hash, expiry);
        when(accounts.findForSetup(hash)).thenReturn(Optional.of(account));
        when(sessions.findByAccountId(account.getId())).thenReturn(List.of());
        when(passwords.encode("Synthetic-password-123")).thenReturn("new-hash");
        return account;
    }

    private org.springframework.test.web.servlet.ResultActions submit() throws Exception {
        return mvc.perform(post("/api/v1/auth/setup").contentType(MediaType.APPLICATION_JSON)
                .content("{\"token\":\"" + TOKEN + "\",\"password\":\"Synthetic-password-123\","
                        + "\"confirmation\":\"Synthetic-password-123\"}"));
    }

    @ParameterizedTest @ValueSource(strings = {"miumartdemo", "other-enterprise"})
    void returnsOnlyServerHeldLoginContextAfterConsumingToken(String key) throws Exception {
        var account = invitation(key, NOW.plusSeconds(60));
        submit().andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(content().json("{\"workspaceKey\":\"" + key + "\",\"loginPath\":\"/login\"}", true));
        assertThat(account.isSetupPending()).isFalse();
        assertThat(account.isMustChangePassword()).isFalse();
        assertThat(account.getPasswordHash()).isEqualTo("new-hash");
        assertThat(account.getSetupTokenHash()).isNull();
        verify(accounts).saveAndFlush(account);
        verify(events).save(any());
        submit().andExpect(status().isBadRequest());
        verify(accounts, times(1)).saveAndFlush(account);
    }

    @Test void expiredTokenReturnsNoLoginContextAndDoesNotChangePassword() throws Exception {
        var account = invitation("miumartdemo", NOW);
        submit().andExpect(status().isBadRequest()).andExpect(jsonPath("$.workspaceKey").doesNotExist());
        assertThat(account.getPasswordHash()).isEqualTo("old-hash");
        verify(accounts, never()).saveAndFlush(any());
    }

    @Test void unknownTokenReturnsNoLoginContext() throws Exception {
        when(accounts.findForSetup(any())).thenReturn(Optional.empty());
        submit().andExpect(status().isBadRequest()).andExpect(jsonPath("$.workspaceKey").doesNotExist());
        verify(accounts, never()).saveAndFlush(any());
    }
}
