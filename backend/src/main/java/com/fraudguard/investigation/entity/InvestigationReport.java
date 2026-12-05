package com.fraudguard.investigation.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "investigation_reports")
public class InvestigationReport {
    @Id private UUID id;
    private UUID caseId;
    private long number;
    private UUID submittedBy;

    @Column(columnDefinition = "text")
    private String protectedReport;

    private Instant submittedAt;

    protected InvestigationReport() {}

    public InvestigationReport(UUID caseId, long number, UUID user, String text, Instant now) {
        id = UUID.randomUUID();
        this.caseId = caseId;
        this.number = number;
        submittedBy = user;
        protectedReport = text;
        submittedAt = now;
    }

    public UUID getId() {
        return id;
    }

    public long getNumber() {
        return number;
    }

    public UUID getSubmittedBy() {
        return submittedBy;
    }

    public String getProtectedReport() {
        return protectedReport;
    }

    public Instant getSubmittedAt() {
        return submittedAt;
    }
}
