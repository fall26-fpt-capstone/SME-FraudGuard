package com.fraudguard;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.fraudguard.integration.email.service.impl.SmtpBusinessMailSender;

import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.Session;
import jakarta.mail.internet.MimeMessage;

import org.junit.jupiter.api.Test;
import org.springframework.mail.javamail.JavaMailSender;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;

class SmtpBusinessMailSenderTest {
    @Test
    void sendsOnlyMinimalUtf8NotificationToOneConfiguredContact() throws Exception {
        var transport = mock(JavaMailSender.class);
        var message = new MimeMessage(Session.getInstance(new Properties()));
        when(transport.createMimeMessage()).thenReturn(message);
        var sender =
                new SmtpBusinessMailSender(
                        transport, "sender@example.test", "https://app.example.test/fraud");
        UUID id = UUID.randomUUID();
        sender.send("contact@example.test", "ALERT_CREATED", id);
        message.saveChanges();
        verify(transport).send(message);
        assertThat(message.getAllRecipients()).hasSize(1);
        assertThat(content(message, "text/plain"))
                .contains(
                        id.toString(),
                        "https://app.example.test/fraud",
                        "Phát hiện giao dịch bất thường")
                .doesNotContain("token=", "password", "findings");
        assertThat(message.getSubject()).contains("Thông báo mới");
        String html = content(message, "text/html");
        assertThat(html)
                .contains(
                        "FraudGuard",
                        "<h1",
                        "Mở FraudGuard",
                        "color:#b42318",
                        "Phát hiện giao dịch bất thường",
                        id.toString(),
                        "https://app.example.test/fraud")
                .doesNotContain("{{", "setup-password", "token=", "<script", "ALERT_CREATED");
        Files.createDirectories(Path.of("target/email-preview"));
        Files.writeString(Path.of("target/email-preview/business-notification.html"), html);
    }

    @Test
    void investigationEmailsExplainEachActionWithoutAttachingCaseContents() throws Exception {
        Map<String, String> scenarios =
                Map.of(
                        "INVESTIGATOR_ASSIGNED", "phân công hiện tại",
                        "SELF_INVESTIGATION_STARTED", "tự điều tra",
                        "FINDINGS_SAVED", "chưa phải là nộp báo cáo",
                        "REPORT_SUBMITTED", "không chứa hoặc đính kèm báo cáo",
                        "ADDITIONAL_WORK_REQUESTED", "nộp lại báo cáo trong ứng dụng",
                        "CASE_CLOSED", "kết luận chính thức");
        for (var scenario : scenarios.entrySet()) {
            var transport = mock(JavaMailSender.class);
            var message = new MimeMessage(Session.getInstance(new Properties()));
            when(transport.createMimeMessage()).thenReturn(message);
            UUID id = UUID.randomUUID();
            new SmtpBusinessMailSender(
                            transport, "sender@example.test", "https://app.example.test/fraud")
                    .send("investigation@example.test", scenario.getKey(), id);
            message.saveChanges();
            String label =
                    com.fraudguard.integration.email.template.FraudGuardMailTemplate.businessLabel(
                            scenario.getKey());
            assertThat(message.getSubject()).isEqualTo("FraudGuard - " + label);
            assertThat(message.getAllRecipients()).hasSize(1);
            assertThat(content(message, "text/plain"))
                    .contains(label, scenario.getValue(), id.toString());
            String html = content(message, "text/html");
            assertThat(html)
                    .contains(
                            label, scenario.getValue(), "CẬP NHẬT ĐIỀU TRA", "bgcolor=\"#0071e3\"")
                    .doesNotContain(scenario.getKey(), "setup-password", "<script");
            var bytes = new java.io.ByteArrayOutputStream();
            message.writeTo(bytes);
            assertThat(bytes.toString(java.nio.charset.StandardCharsets.UTF_8))
                    .doesNotContain("Content-Disposition: attachment");
            verify(transport).send(message);
            Files.createDirectories(Path.of("target/email-preview"));
            Files.writeString(
                    Path.of(
                            "target/email-preview/investigation-"
                                    + scenario.getKey().toLowerCase(Locale.ROOT)
                                    + ".html"),
                    html);
        }
    }

    private String content(Part part, String type) throws Exception {
        if (part.isMimeType(type)) return part.getContent().toString();
        if (part.getContent() instanceof Multipart multipart) {
            for (int i = 0; i < multipart.getCount(); i++) {
                String value = content(multipart.getBodyPart(i), type);
                if (value != null) return value;
            }
        }
        return null;
    }

    @Test
    void rejectsHeaderInjectionMultipleRecipientsAndUnsafeLinks() {
        var transport = mock(JavaMailSender.class);
        assertThatThrownBy(
                        () ->
                                new SmtpBusinessMailSender(
                                        transport,
                                        "sender@example.test",
                                        "http://public.example/fraud"))
                .isInstanceOf(IllegalArgumentException.class);
        var sender =
                new SmtpBusinessMailSender(
                        transport, "sender@example.test", "https://app.example.test/fraud");
        assertThatThrownBy(
                        () ->
                                sender.send(
                                        "a@example.test,b@example.test",
                                        "ALERT_CREATED",
                                        UUID.randomUUID()))
                .hasMessage("Business email submission failed")
                .hasNoCause();
        verify(transport, never()).send(org.mockito.ArgumentMatchers.any(MimeMessage.class));
    }

    @Test
    void sanitizesTransportErrors() {
        var transport = mock(JavaMailSender.class);
        when(transport.createMimeMessage())
                .thenThrow(new IllegalStateException("secret@example.test credential"));
        assertThatThrownBy(
                        () ->
                                new SmtpBusinessMailSender(
                                                transport,
                                                "sender@example.test",
                                                "https://app.example.test/fraud")
                                        .send(
                                                "contact@example.test",
                                                "ALERT_CREATED",
                                                UUID.randomUUID()))
                .hasMessage("Business email submission failed")
                .hasNoCause();
    }
}
