package com.fraudguard.configuration.dto.request;

import com.fraudguard.configuration.dto.*;
import com.fraudguard.configuration.dto.RuleConfiguration.Channel;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.UUID;

public final class ConfigurationRequests {
    private ConfigurationRequests() { }
    public record Save(@PositiveOrZero Long version, @NotNull @Valid RuleConfiguration definition)
            implements ConfigurationInput { }
    public record Samples(@NotNull @PositiveOrZero Long version, @NotNull Channel channel,
                          @JsonDeserialize(using=ExactJsonNodeDeserializer.class) JsonNode rows,
                          @Size(max = 262144) String csv, List<Expected> expected)
            implements ConfigurationInput { }
    public enum Expected { NORMAL, ABNORMAL }
    public record Publish(@NotNull @PositiveOrZero Long version, @NotNull UUID jsonTestId,
                          @NotNull UUID csvTestId, @NotBlank @Size(max = 2000) String reviewNote,
                          @AssertTrue boolean approved) implements ConfigurationInput { }
    public record Ready(@NotBlank @Size(max = 2000) String confirmationReference,
                        @AssertTrue boolean reviewed) implements ConfigurationInput { }
}
