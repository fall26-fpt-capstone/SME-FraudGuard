package com.fraudguard.configuration.dto;

import com.fasterxml.jackson.annotation.JsonAnySetter;

public interface ConfigurationInput {
    @JsonAnySetter
    default void rejectUnknownProperty(String name, Object value) {
        throw new IllegalArgumentException("Unknown configuration property");
    }
}
