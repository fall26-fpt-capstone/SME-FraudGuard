package com.fraudguard;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.fraudguard.auth.dto.request.LoginRequest;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.entity.Account;
import com.fraudguard.auth.entity.AuthSession;
import com.fraudguard.auth.repository.AccountRepository;
import com.fraudguard.auth.repository.AuthSessionRepository;
import com.fraudguard.auth.service.impl.AuthServiceImpl;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.jwt.*;

import java.time.Duration;
import java.util.Optional;
import java.util.UUID;

class JwtLifetimeTest {
    private final AccountRepository accounts = mock(AccountRepository.class);
    private final AuthSessionRepository sessions = mock(AuthSessionRepository.class);
    private final PasswordEncoder passwords = mock(PasswordEncoder.class);
    private final JwtEncoder encoder = mock(JwtEncoder.class);
    private final JwtDecoder decoder = mock(JwtDecoder.class);

    @Test
    void configuredLifetimeControlsTokenAndSessionTogether() {
        var account =
                new Account(
                        "operator@demo.fg",
                        "synthetic-hash",
                        Role.OPERATOR,
                        UUID.randomUUID(),
                        "demo");
        when(accounts.findByLoginName(account.getLoginName())).thenReturn(Optional.of(account));
        when(passwords.matches("synthetic-password", "synthetic-hash")).thenReturn(true);
        when(sessions.save(any())).thenAnswer(i -> i.getArgument(0));
        when(encoder.encode(any()))
                .thenReturn(
                        Jwt.withTokenValue("synthetic-token")
                                .header("alg", "HS256")
                                .subject(account.getId().toString())
                                .build());
        var service = service(Duration.ofMinutes(30));
        var response =
                service.login(
                        new LoginRequest(
                                account.getLoginName(),
                                "synthetic-password",
                                LoginRequest.Portal.ENTERPRISE,
                                "demo"));
        var token = ArgumentCaptor.forClass(JwtEncoderParameters.class);
        var session = ArgumentCaptor.forClass(AuthSession.class);
        verify(encoder).encode(token.capture());
        verify(sessions).save(session.capture());
        var claims = token.getValue().getClaims();
        assertThat(Duration.between(claims.getIssuedAt(), claims.getExpiresAt()))
                .isEqualTo(Duration.ofMinutes(30));
        assertThat(response.expiresAt())
                .isEqualTo(claims.getExpiresAt())
                .isEqualTo(
                        org.springframework.test.util.ReflectionTestUtils.getField(
                                session.getValue(), "expiresAt"));
    }

    @Test
    void acceptsBoundariesAndRejectsNonpositiveOrOverlongLifetime() {
        assertThatCode(() -> service(Duration.ofSeconds(1))).doesNotThrowAnyException();
        assertThatCode(() -> service(Duration.ofHours(8))).doesNotThrowAnyException();
        for (var ttl :
                new Duration[] {
                    Duration.ZERO, Duration.ofSeconds(-1), Duration.ofHours(8).plusSeconds(1)
                })
            assertThatThrownBy(() -> service(ttl)).isInstanceOf(IllegalArgumentException.class);
    }

    private AuthServiceImpl service(Duration ttl) {
        return new AuthServiceImpl(accounts, sessions, passwords, encoder, decoder, ttl);
    }
}
