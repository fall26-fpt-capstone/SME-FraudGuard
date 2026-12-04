package com.fraudguard.workspace.service.impl;

import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.workspace.dto.request.*;
import com.fraudguard.workspace.dto.response.*;
import com.fraudguard.workspace.entity.ConsultationRequest;
import com.fraudguard.workspace.mapper.ConsultationMapper;
import com.fraudguard.workspace.repository.ConsultationRequestRepository;
import com.fraudguard.workspace.service.ConsultationService;
import org.springframework.data.domain.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.net.URI;
import java.util.UUID;
import java.util.regex.Pattern;

@Service
@Transactional
public class ConsultationServiceImpl implements ConsultationService {
    private static final Pattern EMAIL = Pattern.compile("[^\\s@]+@[^\\s@]+\\.[^\\s@]+");
    private static final Pattern PHONE = Pattern.compile("\\+?[0-9][0-9\\s().-]{6,24}");
    private static final Pattern DOMAIN = Pattern.compile("(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\\.)+[a-z]{2,63}", Pattern.CASE_INSENSITIVE);
    private final AuthService auth;
    private final ConsultationRequestRepository requests;

    public ConsultationServiceImpl(AuthService auth, ConsultationRequestRepository requests) {
        this.auth = auth;
        this.requests = requests;
    }

    @Override
    public ConsultationReceipt create(CreateConsultationRequest request) {
        if (request.contactEmail() == null && request.contactPhone() == null) { throw badRequest(); }
        String email = request.contactEmail();
        if (email != null && (!EMAIL.matcher(email).matches() || email.contains("..") || email.endsWith("."))) {
            throw badRequest();
        }
        String phone = request.contactPhone();
        if (phone != null) {
            int digits = phone.replaceAll("[^0-9]", "").length();
            if (!PHONE.matcher(phone).matches() || digits < 8 || digits > 15) { throw badRequest(); }
        }
        if (request.website() != null && !validWebsite(request.website())) { throw badRequest(); }
        var saved = requests.saveAndFlush(new ConsultationRequest(request.enterpriseName(), request.contactName(),
                email, phone, request.website(), request.message()));
        return new ConsultationReceipt(saved.getId(), saved.getStatus(), saved.getCreatedAt());
    }

    private boolean validWebsite(String website) {
        if (website.chars().anyMatch(Character::isWhitespace)) { return false; }
        try {
            URI uri = URI.create(website.contains("://") ? website : "https://" + website);
            return ("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))
                    && uri.getRawUserInfo() == null && uri.getHost() != null && DOMAIN.matcher(uri.getHost()).matches();
        } catch (IllegalArgumentException e) { return false; }
    }

    @Override
    @Transactional(readOnly = true)
    public ConsultationPage list(UUID actorId, UUID sessionId, String status, int page, int size) {
        requireAdmin(actorId, sessionId);
        if (status == null || page < 0 || size < 1 || size > 100 || (long) page * size > Integer.MAX_VALUE) {
            throw badRequest();
        }
        ConsultationStatus filter;
        try { filter = "ALL".equals(status) ? null : ConsultationStatus.valueOf(status); }
        catch (IllegalArgumentException e) { throw badRequest(); }
        var result = requests.search(filter, PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt", "id")));
        return new ConsultationPage(result.getContent().stream().map(ConsultationMapper::response).toList(),
                page, size, result.getTotalElements(), result.getTotalPages());
    }

    @Override
    @Transactional(readOnly = true)
    public ConsultationResponse get(UUID actorId, UUID sessionId, UUID id) {
        requireAdmin(actorId, sessionId);
        return ConsultationMapper.response(find(id));
    }

    @Override
    public ConsultationResponse markConsulted(UUID actorId, UUID sessionId, UUID id, MarkConsultedRequest request) {
        requireAdmin(actorId, sessionId);
        var consultation = find(id);
        if (!consultation.getVersion().equals(request.version())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Request changed; reload before saving");
        }
        if (consultation.getStatus() != ConsultationStatus.CONSULTED) {
            consultation.markConsulted(actorId);
            requests.saveAndFlush(consultation);
        }
        return ConsultationMapper.response(consultation);
    }

    private void requireAdmin(UUID actorId, UUID sessionId) {
        var actor = auth.resolveSession(actorId, sessionId);
        if (actor.role() != Role.PLATFORM_ADMIN || actor.workspaceId() != null || actor.mustChangePassword()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Platform Admin access required");
        }
    }

    private ConsultationRequest find(UUID id) {
        return requests.findById(id).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Consultation request not found"));
    }

    private ResponseStatusException badRequest() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, "Check consultation fields, contact channel, status and pagination");
    }
}
