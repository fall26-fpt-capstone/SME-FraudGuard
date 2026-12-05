package com.fraudguard.configuration.dto.response;

import com.fraudguard.configuration.dto.RuleConfiguration.Rule;

import java.time.Instant;
import java.util.UUID;

public record RuleLibraryResponse(
        UUID id, long version, Rule rule, boolean deleted, UUID updatedBy, Instant updatedAt) {}
