package com.fraudguard.integration.email.service.impl;

import com.fraudguard.integration.email.service.SetupMailSender;

import jakarta.mail.internet.InternetAddress;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.HtmlUtils;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.Set;

@Service
@ConditionalOnProperty(name = "email.enabled", havingValue = "true")
public class SmtpSetupMailSender implements SetupMailSender {
    private final JavaMailSender sender;
    private final String from;
    private final String setupUrl;

    public SmtpSetupMailSender(
            JavaMailSender sender,
            @Value("${email.from:}") String from,
            @Value("${email.setup-url:}") String setupUrl) {
        this.sender = sender;
        this.from = address(from);
        this.setupUrl = checkedUrl(setupUrl);
    }

    public void send(String recipient, String loginName, String token) {
        if (loginName == null
                || loginName.contains("\r")
                || loginName.contains("\n")
                || token == null
                || !token.matches("[A-Za-z0-9_-]{43}"))
            throw new IllegalArgumentException("Invalid setup message inputs");
        try {
            var message = sender.createMimeMessage();
            var helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from, "FraudGuard");
            helper.setTo(address(recipient));
            helper.setSubject("FraudGuard - Thiết lập mật khẩu tài khoản");
            // Fragment tokens do not reach web-server access logs; FE submits the token in JSON.
            String link = setupUrl + "#token=" + token;
            String html =
                    new ClassPathResource("templates/email/account-setup.html")
                            .getContentAsString(StandardCharsets.UTF_8)
                            .replace("{{setupLink}}", HtmlUtils.htmlEscape(link, "UTF-8"))
                            .replace("{{loginName}}", HtmlUtils.htmlEscape(loginName, "UTF-8"));
            helper.setText(
                    """
Xin chào,

Tài khoản FraudGuard của bạn: %s

Mở liên kết sau để thiết lập mật khẩu:
%s#token=%s

Liên kết chỉ dùng một lần, có hiệu lực trong 24 giờ. Yêu cầu gửi lại sẽ vô hiệu liên kết cũ.
Không chia sẻ liên kết này. Nếu bạn không mong đợi lời mời, vui lòng liên hệ quản trị viên.

FraudGuard
"""
                            .formatted(loginName, setupUrl, token),
                    html);
            sender.send(message);
        } catch (Exception ignored) {
            // Provider errors may contain addresses or credentials; expose only a fixed message.
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Setup email could not be submitted; delivery remains pending");
        }
    }

    private static String address(String value) {
        try {
            if (value == null || value.contains("\r") || value.contains("\n"))
                throw new IllegalArgumentException();
            var parsed = InternetAddress.parse(value, true);
            if (parsed.length != 1
                    || parsed[0].getPersonal() != null
                    || !parsed[0].getAddress().contains("@")) throw new IllegalArgumentException();
            parsed[0].validate();
            return parsed[0].getAddress();
        } catch (Exception ignored) {
            throw new IllegalArgumentException("A single email address is required");
        }
    }

    private static String checkedUrl(String value) {
        try {
            var uri = URI.create(value);
            boolean local = Set.of("localhost", "127.0.0.1", "[::1]").contains(uri.getHost());
            if ((!"https".equals(uri.getScheme()) && !(local && "http".equals(uri.getScheme())))
                    || uri.getHost() == null
                    || uri.getUserInfo() != null
                    || uri.getRawQuery() != null
                    || uri.getRawFragment() != null
                    || uri.getPath() == null
                    || !uri.getPath().endsWith("/setup-password"))
                throw new IllegalArgumentException();
            return uri.toASCIIString();
        } catch (Exception ignored) {
            throw new IllegalArgumentException(
                    "Configure an HTTPS setup-password URL; HTTP is allowed only on loopback");
        }
    }
}
