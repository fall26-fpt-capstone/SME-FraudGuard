package com.fraudguard.workspace.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.constraints.*;
import java.util.UUID;

public final class HandoverRequests {
    private HandoverRequests() { }
    public interface Input {
        @JsonAnySetter default void rejectUnknown(String name, Object value) { throw new IllegalArgumentException("Unknown handover property"); }
    }
    public record Review(@NotNull @PositiveOrZero Long version, @NotNull UUID releaseId,
                         @NotNull Boolean approved, @Size(max = 2000) String comment) implements Input { }
    public record Change(@NotNull @PositiveOrZero Long version, @NotBlank @Size(max = 2000) String comment) implements Input { }
    public record Activate(@NotNull @PositiveOrZero Long version, @NotNull UUID releaseId,
                           @NotNull @AssertTrue Boolean accepted) implements Input { }
}
