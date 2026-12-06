package com.fraudguard.detection.dto.request;

import jakarta.validation.constraints.*;
import com.fasterxml.jackson.annotation.JsonCreator;
import com.fasterxml.jackson.databind.JsonNode;

public record AiConnectionRequest(@NotNull Boolean enabled, @NotNull @Min(0) Long version) {
    @JsonCreator(mode = JsonCreator.Mode.DELEGATING)
    public static AiConnectionRequest from(JsonNode value) {
        if (value == null || !value.isObject() || value.size() != 2
                || !value.path("enabled").isBoolean() || !value.path("version").isIntegralNumber()
                || !value.path("version").canConvertToLong())
            throw new IllegalArgumentException("Provide boolean enabled and integer version only");
        return new AiConnectionRequest(value.get("enabled").booleanValue(), value.get("version").longValue());
    }
}
