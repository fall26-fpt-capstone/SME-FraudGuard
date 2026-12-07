package com.fraudguard.member.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fraudguard.auth.dto.response.Role;

import jakarta.validation.constraints.*;

import java.util.Set;

public final class PersonnelRequests {
    private PersonnelRequests() {}

    public interface Input {
        @JsonAnySetter
        default void unknown(String name, Object value) {
            throw new IllegalArgumentException("Unknown personnel property");
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "CreatePersonnelRequest")
    public record Create(
            @NotBlank @Pattern(regexp = "[a-z0-9][a-z0-9._-]{0,39}") String username,
            @NotBlank @Size(max = 120) String displayName,
            @NotBlank @Email @Size(max = 254) String contactEmail,
            @NotNull Role role,
            @NotBlank @Size(max = 2000) String confirmationReference,
            @NotBlank @Size(max = 254) String requester)
            implements Input {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ChangePersonnelRequest")
    public record Change(
            @NotNull @PositiveOrZero Long version,
            Role role,
            @NotNull Boolean lock,
            @NotBlank @Size(max = 2000) String confirmationReference)
            implements Input {}

    public record Lifecycle(@NotNull @PositiveOrZero Long version,
            @NotBlank @Size(max=2000) String confirmationReference) implements Input {}

    public record Version(@NotNull @PositiveOrZero Long version) implements Input {}

    public record Grants(
            @NotNull @PositiveOrZero Long version,
            @NotNull @Size(max = 100)
                    Set<@Pattern(regexp = "[A-Za-z_][A-Za-z0-9_]{0,63}") String> fields)
            implements Input {}

    public record ReplaceAdministrator(
            @NotNull java.util.UUID previousAdminId,
            @NotNull @PositiveOrZero Long version,
            @NotBlank @Pattern(regexp = "[a-z0-9][a-z0-9._-]{0,39}") String username,
            @NotBlank @Size(max = 120) String displayName,
            @NotBlank @Email @Size(max = 254) String deliveryEmail,
            @NotBlank @Size(max = 2000) String confirmationReference)
            implements Input {}
}
