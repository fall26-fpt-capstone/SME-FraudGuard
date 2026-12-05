package com.fraudguard.configuration.dto.request;

import com.fraudguard.configuration.dto.ConfigurationInput;
import com.fraudguard.configuration.dto.RuleConfiguration.Rule;

import jakarta.validation.constraints.*;

public record RuleLibraryRequest(@PositiveOrZero Long version, @NotNull Rule rule)
        implements ConfigurationInput {}
