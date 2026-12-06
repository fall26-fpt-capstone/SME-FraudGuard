package com.fraudguard.investigation.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;

import jakarta.validation.constraints.*;

import java.util.*;

public final class CaseRequests {
    private CaseRequests() {}

    public enum Conclusion {
        CONFIRMED_FRAUD,
        ABNORMAL_LEGITIMATE,
        FALSE_ALERT,
        INSUFFICIENT_EVIDENCE
    }

    public interface Input {
        @JsonAnySetter
        default void unknown(String name, Object value) {
            throw new IllegalArgumentException("Unknown case property");
        }
    }

    @io.swagger.v3.oas.annotations.media.Schema(name = "CreateCaseRequest")
    public record Create(
            @NotBlank @Size(max = 255) String title,
            @NotBlank @Size(max = 2000) String description,
            @NotNull @Size(min = 1, max = 100) Set<@NotNull UUID> alertIds)
            implements Input {}

    public record Assign(
            @NotNull @PositiveOrZero Long version,
            @NotNull UUID investigatorId,
            @NotBlank @Size(max = 2000) String note)
            implements Input {}

    public record Note(
            @NotNull @PositiveOrZero Long version,
            @NotBlank @Size(max = 20000) String findings,
            @NotNull @Size(max = 100) Set<@NotNull UUID> transactionIds)
            implements Input {}

    public record Start(
            @NotNull @PositiveOrZero Long version, @NotBlank @Size(max = 2000) String note)
            implements Input {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "SubmitInvestigationReportRequest")
    public record Report(
            @NotNull @PositiveOrZero Long version,
            @NotBlank @Size(max = 20000) String findings,
            @NotNull Conclusion proposedConclusion)
            implements Input {}

    @io.swagger.v3.oas.annotations.media.Schema(name = "ReviewCaseRequest")
    public record Review(
            @NotNull @PositiveOrZero Long version,
            @NotNull Boolean approved,
            Conclusion conclusion,
            @NotBlank @Size(max = 2000) String note)
            implements Input {}
}
