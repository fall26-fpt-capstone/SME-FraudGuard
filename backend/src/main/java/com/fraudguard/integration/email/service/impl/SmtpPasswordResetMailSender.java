package com.fraudguard.integration.email.service.impl;

import com.fraudguard.integration.email.service.PasswordResetMailSender;
import com.fraudguard.integration.email.template.FraudGuardMailTemplate;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.javamail.*;
import org.springframework.stereotype.Service;

@Service
@ConditionalOnProperty(name = "email.enabled", havingValue = "true")
public class SmtpPasswordResetMailSender implements PasswordResetMailSender {
    private final JavaMailSender sender;
    private final String from, resetUrl, portal;

    public SmtpPasswordResetMailSender(
            JavaMailSender sender,
            @Value("${email.from:}") String from,
            @Value("${email.reset-url:}") String resetUrl,
            @Value("${email.portal-url:}") String portal) {
        this.sender = sender;
        this.from = SmtpSetupMailSender.address(from);
        this.resetUrl = SmtpSetupMailSender.checkedUrl(resetUrl, "/reset-password");
        this.portal = SmtpSetupMailSender.checkedUrl(portal, "");
    }

    public void resetLink(String recipient, String loginName, String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{43}"))
            throw new IllegalArgumentException("Invalid reset token");
        send(recipient, loginName, token);
    }

    public void changed(String recipient, String loginName) {
        send(recipient, loginName, null);
    }

    private void send(String recipient, String loginName, String token) {
        try {
            if (loginName == null || loginName.contains("\r") || loginName.contains("\n"))
                throw new IllegalArgumentException();
            boolean reset = token != null;
            String link = reset ? resetUrl + "#token=" + token : portal;
            var message = sender.createMimeMessage();
            var helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(from, "FraudGuard");
            helper.setTo(SmtpSetupMailSender.address(recipient));
            helper.setSubject(
                    reset
                            ? "FraudGuard - Đặt lại mật khẩu"
                            : "FraudGuard - Mật khẩu đã được thay đổi");
            String text =
                    reset
                            ? "Bạn đã yêu cầu đặt lại mật khẩu FraudGuard.\nTài khoản: "
                                    + loginName
                                    + "\nMở liên kết (một lần, 30 phút): "
                                    + link
                                    + "\nNếu không phải bạn yêu cầu, hãy bỏ qua email này."
                            : "Mật khẩu tài khoản FraudGuard của bạn đã được thay đổi.\nTài khoản: "
                                    + loginName
                                    + "\n"
                                    + "Các phiên đăng nhập cũ đã được thu hồi. Nếu không phải bạn"
                                    + " thực hiện, hãy liên hệ quản trị viên ngay.\n"
                                    + "Đăng nhập: "
                                    + link;
            helper.setText(text, FraudGuardMailTemplate.passwordRecovery(loginName, link, reset));
            sender.send(message);
        } catch (Exception ex) {
            throw new IllegalStateException("Recovery email submission failed");
        }
    }
}
