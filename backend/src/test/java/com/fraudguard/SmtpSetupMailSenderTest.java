package com.fraudguard;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.fraudguard.integration.email.service.impl.SmtpSetupMailSender;

import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;

import org.junit.jupiter.api.Test;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.web.server.ResponseStatusException;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Properties;

class SmtpSetupMailSenderTest {
    private static final String TOKEN = "a".repeat(43);

    @Test
    void sendsUtf8HtmlAndTextAlternativesWithSingleRecipientAndFragmentToken() throws Exception {
        var transport = mock(JavaMailSender.class);
        var message = new MimeMessage(Session.getInstance(new Properties()));
        when(transport.createMimeMessage()).thenReturn(message);
        var sender =
                new SmtpSetupMailSender(
                        transport,
                        "sender@example.test",
                        "https://app.example.test/setup-password");
        sender.send("recipient@example.test", "operator@enterprise.fg", TOKEN);
        verify(transport).send(message);
        assertThat(message.getAllRecipients()).hasSize(1);
        assertThat(message.getAllRecipients()[0].toString()).isEqualTo("recipient@example.test");
        assertThat(message.getSubject()).contains("Thiết lập mật khẩu");
        message.saveChanges();
        String text = content(message, "text/plain");
        String html = content(message, "text/html");
        assertThat(text)
                .contains("operator@enterprise.fg", "/setup-password#token=" + TOKEN, "24 giờ")
                .doesNotContain("?token=");
        assertThat(html)
                .contains(
                        "FraudGuard",
                        "<h1",
                        "Thiết lập mật khẩu",
                        "operator@enterprise.fg",
                        "href=\"https://app.example.test/setup-password#token=" + TOKEN + "\"")
                .doesNotContain("{{", "<script", "<img", "?token=");
        Files.createDirectories(Path.of("target/email-preview"));
        Files.writeString(Path.of("target/email-preview/account-setup.html"), html);
    }

    @Test
    void escapesDynamicAccountTextInHtml() throws Exception {
        var transport = mock(JavaMailSender.class);
        var message = new MimeMessage(Session.getInstance(new Properties()));
        when(transport.createMimeMessage()).thenReturn(message);
        var sender =
                new SmtpSetupMailSender(
                        transport,
                        "sender@example.test",
                        "https://app.example.test/setup-password");
        sender.send("recipient@example.test", "<b>unsafe&\"name</b>{{setupLink}}", TOKEN);
        message.saveChanges();
        assertThat(content(message, "text/html"))
                .contains("&lt;b&gt;unsafe&amp;&quot;name&lt;/b&gt;{{setupLink}}")
                .doesNotContain("<b>unsafe");
    }

    private String content(Part part, String type) throws Exception {
        if (part.isMimeType(type)) return part.getContent().toString();
        if (part.getContent() instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                String result = content(multipart.getBodyPart(i), type);
                if (result != null) return result;
            }
        }
        return null;
    }

    @Test
    void providerFailureExposesNoProviderDetailsOrCause() {
        var transport = mock(JavaMailSender.class);
        when(transport.createMimeMessage())
                .thenReturn(new MimeMessage(Session.getInstance(new Properties())));
        doThrow(new MailSendException("PRIVATE-PROVIDER-DETAIL"))
                .when(transport)
                .send(any(MimeMessage.class));
        var sender =
                new SmtpSetupMailSender(
                        transport, "sender@example.test", "http://localhost:3000/setup-password");
        assertThatThrownBy(
                        () ->
                                sender.send(
                                        "recipient@example.test", "operator@enterprise.fg", TOKEN))
                .isInstanceOfSatisfying(
                        ResponseStatusException.class,
                        e -> assertThat(e.getStatusCode().value()).isEqualTo(503))
                .hasMessageNotContaining("PRIVATE-PROVIDER-DETAIL")
                .hasNoCause();
    }

    @Test
    void rejectsUnsafeDestinationsAndSetupUrls() {
        var transport = mock(JavaMailSender.class);
        for (String url :
                new String[] {
                    "http://public.example.test/setup-password",
                    "https://app.example.test/setup-password?next=evil",
                    "https://user:pass@app.example.test/setup-password",
                    "https://app.example.test/setup-password#token=old",
                    "",
                    "https://app.example.test/other"
                })
            assertThatThrownBy(() -> new SmtpSetupMailSender(transport, "sender@example.test", url))
                    .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(
                        () ->
                                new SmtpSetupMailSender(
                                        transport,
                                        "a@example.test,b@example.test",
                                        "https://app.example.test/setup-password"))
                .isInstanceOf(IllegalArgumentException.class);
        var sender =
                new SmtpSetupMailSender(
                        transport,
                        "sender@example.test",
                        "https://app.example.test/setup-password");
        assertThatThrownBy(
                        () ->
                                sender.send(
                                        "recipient@example.test",
                                        "operator\r\nBcc: injected",
                                        TOKEN))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> sender.send("recipient@example.test", "operator", "invalid"))
                .isInstanceOf(IllegalArgumentException.class);
        verifyNoInteractions(transport);
    }
}
