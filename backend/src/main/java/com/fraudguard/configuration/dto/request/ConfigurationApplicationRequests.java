package com.fraudguard.configuration.dto.request;

import com.fraudguard.configuration.dto.ConfigurationInput;

import jakarta.validation.constraints.*;

import java.util.UUID;

public final class ConfigurationApplicationRequests {
    private ConfigurationApplicationRequests() {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "SubmitConfigurationApplication")
    public record Submit(
            @NotNull UUID baseReleaseId,
            @NotNull UUID releaseId,
            @NotBlank @Size(max = 2000) String confirmationReference)
            implements ConfigurationInput {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ReviewConfigurationApplication")
    public record Review(
            @NotNull @PositiveOrZero Long version,
            @NotNull Boolean approved,
            @Size(max = 2000) String comment)
            implements ConfigurationInput {}

    public record Changes(
            @NotNull @PositiveOrZero Long version, @NotBlank @Size(max = 2000) String comment)
            implements ConfigurationInput {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ApplyConfigurationApplication")
    public record Apply(@NotNull @PositiveOrZero Long version, @AssertTrue boolean accepted)
            implements ConfigurationInput {}
}
