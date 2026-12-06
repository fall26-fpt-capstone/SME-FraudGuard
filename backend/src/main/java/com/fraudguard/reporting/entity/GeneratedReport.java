package com.fraudguard.reporting.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "generated_reports")
public class GeneratedReport {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID generatedBy;
    private Instant generatedAt;
    private Instant periodFrom;
    private Instant periodTo;

    @Column(length = 20)
    private String category;

    @Column(columnDefinition = "text")
    private String counts;

    protected GeneratedReport() {}

    public GeneratedReport(
            UUID workspace,
            UUID actor,
            Instant now,
            Instant from,
            Instant to,
            String category,
            String counts) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        generatedBy = actor;
        generatedAt = now;
        periodFrom = from;
        periodTo = to;
        this.category = category;
        this.counts = counts;
    }

    public UUID getId() {
        return id;
    }

    public UUID getWorkspaceId() {
        return workspaceId;
    }

    public UUID getGeneratedBy() {
        return generatedBy;
    }

    public Instant getGeneratedAt() {
        return generatedAt;
    }

    public Instant getPeriodFrom() {
        return periodFrom;
    }

    public Instant getPeriodTo() {
        return periodTo;
    }

    public String getCategory() {
        return category;
    }

    public String getCounts() {
        return counts;
    }
}
