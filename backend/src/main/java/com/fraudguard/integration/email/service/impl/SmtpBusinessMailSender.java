package com.fraudguard.integration.email.service.impl;

import com.fraudguard.integration.email.service.BusinessMailSender;
import com.fraudguard.integration.email.template.FraudGuardMailTemplate;

import jakarta.mail.internet.InternetAddress;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.mail.javamail.*;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.util.*;

@Service
@ConditionalOnProperty(name = "email.enabled", havingValue = "true")
public class SmtpBusinessMailSender implements BusinessMailSender {
    private final JavaMailSender sender;
    private final String from, portal;

    public SmtpBusinessMailSender(
            JavaMailSender sender,
            @Value("${email.from:}") String from,
            @Value("${email.portal-url:}") String portal) {
        this.sender = sender;
        this.from = address(from);
        try {
            var uri = URI.create(portal);
            boolean local = Set.of("localhost", "127.0.0.1", "[::1]").contains(uri.getHost());
            if ((!"https".equals(uri.getScheme()) && !(local && "http".equals(uri.getScheme())))
                    || uri.getHost() == null
                    || uri.getUserInfo() != null
                    || uri.getRawQuery() != null
                    || uri.getRawFragment() != null) throw new IllegalArgumentException();
            this.portal = uri.toASCIIString();
        } catch (Exception ex) {
            throw new IllegalArgumentException(
                    "Configure an HTTPS email portal URL; HTTP is allowed only on loopback");
        }
    }

    public void send(String recipient, String kind, UUID id) {
        if (kind == null || !kind.matches("[A-Z_]{1,40}") || id == null)
            throw new IllegalArgumentException("Invalid business notification");
        try {
            var message = sender.createMimeMessage();
            var helper = new MimeMessageHelper(message, true, "UTF-8");
            helper.setFrom(from, "FraudGuard");
            helper.setTo(address(recipient));
            helper.setSubject(FraudGuardMailTemplate.businessSubject(kind));
            helper.setText(
                    FraudGuardMailTemplate.businessMessage(kind)
                            + "\nLoại: "
                            + FraudGuardMailTemplate.businessLabel(kind)
                            + "\nMã thông báo: "
                            + id
                            + "\nĐăng nhập để xem: "
                            + portal,
                    FraudGuardMailTemplate.business(kind, id, portal));
            sender.send(message);
        } catch (Exception ex) {
            throw new IllegalStateException("Business email submission failed");
        }
    }

    private static String address(String value) {
        try {
            if (value == null || value.contains("\r") || value.contains("\n"))
                throw new IllegalArgumentException();
            var list = InternetAddress.parse(value, true);
            if (list.length != 1
                    || list[0].getPersonal() != null
                    || !list[0].getAddress().contains("@")) throw new IllegalArgumentException();
            list[0].validate();
            return list[0].getAddress();
        } catch (Exception ex) {
            throw new IllegalArgumentException("A single contact email address is required");
        }
    }
}
