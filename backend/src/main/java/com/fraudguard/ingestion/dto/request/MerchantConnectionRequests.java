package com.fraudguard.ingestion.dto.request;
import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.constraints.*;
public final class MerchantConnectionRequests {
    private MerchantConnectionRequests() {}
    public interface Input {
        @JsonAnySetter default void unknown(String name,Object value) { throw new IllegalArgumentException("Unknown connection property"); }
    }
    @io.swagger.v3.oas.annotations.media.Schema(name="CreateMerchantConnectionRequest")
    public record Create(@NotBlank @Size(max=120) String label, @NotBlank @Size(max=500) String sourceUrl) implements Input {}
    @io.swagger.v3.oas.annotations.media.Schema(name="MerchantConnectionStatusRequest")
    public record Status(@NotNull @PositiveOrZero Long version, @NotNull Boolean enabled) implements Input {}
    @io.swagger.v3.oas.annotations.media.Schema(name="RotateMerchantConnectionSecretRequest")
    public record Rotate(@NotNull @PositiveOrZero Long version) implements Input {}
}
