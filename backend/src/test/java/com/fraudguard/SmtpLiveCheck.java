package com.fraudguard;

import static org.junit.jupiter.api.Assertions.fail;

import org.junit.jupiter.api.Test;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.autoconfigure.mail.MailSenderAutoConfiguration;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;

/**
 * Explicit opt-in only: -Dtest=SmtpLiveCheck. Sends one smoke email to the configured sender
 * itself.
 */
class SmtpLiveCheck {
    @Configuration(proxyBeanMethods = false)
    @Import(MailSenderAutoConfiguration.class)
    static class Config {}

    @Test
    void configuredSmtpAcceptsOneSmokeMessageToOwnMailbox() {
        try (var context =
                new SpringApplicationBuilder(Config.class)
                        .web(WebApplicationType.NONE)
                        .properties(
                                "spring.profiles.active=smtp-live-check",
                                "spring.config.additional-location=optional:file:./.env[.properties]",
                                "spring.main.banner-mode=off")
                        .run()) {
            String username = context.getEnvironment().getProperty("spring.mail.username", "");
            if (username.isBlank())
                fail("Configure local SMTP credentials before the opt-in live check");
            var message = new SimpleMailMessage();
            message.setFrom(username);
            message.setTo(username);
            message.setSubject("FraudGuard - Kiểm tra kết nối SMTP");
            message.setText(
                    "Email kiểm tra từ backend FraudGuard. SMTP đã nhận yêu cầu gửi nếu bài kiểm"
                        + " tra thành công. Email này không chứa mật khẩu hoặc liên kết kích hoạt"
                        + " tài khoản.");
            context.getBean(JavaMailSender.class).send(message);
        } catch (Exception ignored) {
            fail("Live SMTP check failed; provider details are suppressed to protect credentials");
        }
    }
}
