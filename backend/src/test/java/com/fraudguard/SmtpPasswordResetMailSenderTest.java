package com.fraudguard;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.fraudguard.auth.dto.request.PasswordRecoveryRequests.*;
import com.fraudguard.integration.email.service.impl.SmtpPasswordResetMailSender;

import jakarta.mail.*;
import jakarta.mail.internet.MimeMessage;

import org.junit.jupiter.api.Test;
import org.springframework.mail.javamail.JavaMailSender;

import java.nio.file.*;
import java.util.Properties;

class SmtpPasswordResetMailSenderTest {
    @Test
    void resetAndConfirmationUseSharedLayoutAndUtf8AlternativesWithoutPasswords() throws Exception {
        for (boolean reset : new boolean[] {true, false}) {
            var transport = mock(JavaMailSender.class);
            var message = new MimeMessage(Session.getInstance(new Properties()));
            when(transport.createMimeMessage()).thenReturn(message);
            var sender =
                    new SmtpPasswordResetMailSender(
                            transport,
                            "sender@example.test",
                            "https://app.example.test/reset-password",
                            "https://app.example.test/fraud");
            String token = "a".repeat(43), login = "<b>operator&\"name</b>{{actionUrl}}";
            if (reset) sender.resetLink("recipient@example.test", login, token);
            else sender.changed("recipient@example.test", login);
            message.saveChanges();
            verify(transport).send(message);
            assertThat(message.getAllRecipients()).hasSize(1);
            String text = content(message, "text/plain"), html = content(message, "text/html");
            assertThat(html)
                    .contains(
                            "FraudGuard",
                            "bgcolor=\"#0071e3\"",
                            "&lt;b&gt;operator&amp;&quot;name&lt;/b&gt;{{actionUrl}}")
                    .doesNotContain("<b>operator", "?token=", "<script");
            if (reset) {
                assertThat(text).contains("30 phút", "#token=" + token);
                assertThat(html)
                        .contains("Đặt lại mật khẩu", "30 phút", "/reset-password#token=" + token);
            } else {
                assertThat(html)
                        .contains("Mật khẩu đã được thay đổi", "phiên đăng nhập cũ")
                        .doesNotContain(token, "#token=", "/reset-password");
                assertThat(text).doesNotContain(token);
            }
            Files.createDirectories(Path.of("target/email-preview"));
            Files.writeString(
                    Path.of(
                            "target/email-preview/"
                                    + (reset ? "password-reset" : "password-changed")
                                    + ".html"),
                    html);
        }
    }

    @Test
    void unsafeConfigurationHeaderInjectionAndProviderDetailsFailSafely() {
        var transport = mock(JavaMailSender.class);
        for (String url :
                new String[] {
                    "http://public.example/reset-password",
                    "https://user:pass@app.example/reset-password",
                    "https://app.example/reset-password?token=x",
                    "https://app.example/setup-password"
                })
            assertThatThrownBy(
                            () ->
                                    new SmtpPasswordResetMailSender(
                                            transport,
                                            "sender@example.test",
                                            url,
                                            "https://app.example/fraud"))
                    .isInstanceOf(IllegalArgumentException.class);
        var sender =
                new SmtpPasswordResetMailSender(
                        transport,
                        "sender@example.test",
                        "https://app.example/reset-password",
                        "https://app.example/fraud");
        assertThatThrownBy(
                        () ->
                                sender.resetLink(
                                        "one@example.test,two@example.test",
                                        "operator",
                                        "a".repeat(43)))
                .hasMessage("Recovery email submission failed")
                .hasNoCause();
        when(transport.createMimeMessage())
                .thenThrow(new IllegalStateException("PRIVATE PROVIDER"));
        assertThatThrownBy(() -> sender.resetLink("one@example.test", "operator", "a".repeat(43)))
                .hasMessage("Recovery email submission failed")
                .hasNoCause();
    }

    @Test
    void requestStringRepresentationsRedactCredentialsAndDeliveryStopsAfterFiveAttempts() {
        String secret = "b".repeat(43), password = "Private-password-123";
        assertThat(new Reset(secret, password, password).toString())
                .doesNotContain(secret, password);
        var item =
                new com.fraudguard.auth.entity.RecoveryMail(
                        java.util.UUID.randomUUID(), "RESET_LINK", 1, java.time.Instant.now());
        for (int i = 0; i < 5; i++) item.failed(java.time.Instant.now());
        assertThat(item.getStatus()).isEqualTo("FAILED");
        assertThat(item.getNextAttemptAt()).isNull();
    }

    private String content(Part part, String type) throws Exception {
        if (part.isMimeType(type)) return part.getContent().toString();
        if (part.getContent() instanceof Multipart multi)
            for (int i = 0; i < multi.getCount(); i++) {
                String found = content(multi.getBodyPart(i), type);
                if (found != null) return found;
            }
        return null;
    }
}
