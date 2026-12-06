package com.fraudguard.detection.service.impl;

import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.service.AuthService;
import com.fraudguard.detection.dto.request.AiConnectionRequest;
import com.fraudguard.detection.dto.response.AiConnectionResponse;
import com.fraudguard.detection.entity.AiConnectionSetting;
import com.fraudguard.detection.entity.AiConnectionEvent;
import com.fraudguard.detection.repository.AiConnectionSettingRepository;
import com.fraudguard.detection.repository.AiConnectionEventRepository;
import com.fraudguard.detection.service.AiConnectionService;
import com.fraudguard.integration.ai.service.AiClassifier;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;
import java.time.Clock;
import java.util.UUID;

@Service
@Transactional
public class AiConnectionServiceImpl implements AiConnectionService {
    private static final UUID ID = UUID.fromString("00000000-0000-0000-0000-000000000001");
    private final AuthService auth;
    private final AiConnectionEventRepository events;
    private final AiClassifier ai;
    private final AiConnectionSettingRepository settings;
    private final Clock clock;

    public AiConnectionServiceImpl(AuthService auth, AiConnectionEventRepository events, AiClassifier ai,
            AiConnectionSettingRepository settings, Clock clock) {
        this.auth = auth; this.events = events; this.ai = ai; this.settings = settings; this.clock = clock;
    }

    @Transactional(readOnly = true)
    public boolean enabled() { return setting().isEnabled(); }

    @Transactional(readOnly = true)
    public AiConnectionResponse get(UUID actor, UUID session) {
        admin(actor, session);
        return view(setting());
    }

    public AiConnectionResponse update(UUID actor, UUID session, AiConnectionRequest request) {
        admin(actor, session);
        var current = setting();
        if (current.getVersion() != request.version())
            throw new ResponseStatusException(HttpStatus.CONFLICT, "AI connection changed; reload before saving");
        if (current.isEnabled() != request.enabled()) {
            current.update(request.enabled(), actor, clock.instant());
            settings.saveAndFlush(current);
            events.saveAndFlush(new AiConnectionEvent(actor, request.enabled(), current.getVersion(), clock.instant()));
        }
        return view(current);
    }

    private AiConnectionSetting setting() { return settings.findById(ID).orElseThrow(); }

    private void admin(UUID actor, UUID session) {
        var account = auth.resolveSession(actor, session);
        if (account.mustChangePassword() || account.role() != Role.PLATFORM_ADMIN || account.workspaceId() != null)
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Platform Admin required");
    }

    private AiConnectionResponse view(AiConnectionSetting setting) {
        var health = ai.connection();
        String state = !setting.isEnabled() ? "DISABLED" : !health.configured() ? "NOT_CONFIGURED"
                : health.available() ? "READY" : "UNAVAILABLE";
        return new AiConnectionResponse(setting.isEnabled(), health.configured(), health.available(),
                state, health.modelVersion(), setting.getVersion(), setting.getUpdatedAt(), setting.getUpdatedBy());
    }
}
