package com.fraudguard.investigation.entity;

import jakarta.persistence.*;

import java.util.UUID;

@Entity
@Table(name = "investigation_case_alerts")
public class CaseAlert {
    @Id private UUID id;
    private UUID caseId;
    private UUID alertId;

    protected CaseAlert() {}

    public CaseAlert(UUID caseId, UUID alertId) {
        id = UUID.randomUUID();
        this.caseId = caseId;
        this.alertId = alertId;
    }

    public UUID getAlertId() {
        return alertId;
    }
}
