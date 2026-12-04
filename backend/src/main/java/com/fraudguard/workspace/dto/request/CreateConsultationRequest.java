package com.fraudguard.workspace.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import jakarta.validation.constraints.*;

public record CreateConsultationRequest(
        @NotBlank @Size(max = 255) String enterpriseName,
        @NotBlank @Size(max = 120) String contactName,
        @Email @Size(max = 254) String contactEmail,
        @Size(max = 40) String contactPhone,
        @Size(max = 255) String website,
        @NotBlank @Size(max = 2000) String message) {
    public CreateConsultationRequest {
        enterpriseName = normalized(enterpriseName);
        contactName = normalized(contactName);
        contactEmail = normalized(contactEmail);
        contactPhone = normalized(contactPhone);
        website = normalized(website);
        message = normalized(message);
    }

    private static String normalized(String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }

    @JsonAnySetter
    public void rejectUnknownProperty(String name, Object value) {
        throw new IllegalArgumentException("Unknown consultation property");
    }

    @Override
    public String toString() { return "CreateConsultationRequest[contactData=REDACTED]"; }
}
