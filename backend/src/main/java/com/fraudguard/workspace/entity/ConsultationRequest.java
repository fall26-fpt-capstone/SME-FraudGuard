package com.fraudguard.workspace.entity;

import com.fraudguard.workspace.dto.response.ConsultationStatus;
import jakarta.persistence.*;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

@Entity
@Table(name = "consultation_requests")
public class ConsultationRequest {
    @Id private UUID id;
    @Column(name = "enterprise_name", nullable = false, length = 255) private String enterpriseName;
    @Column(name = "contact_name", nullable = false, length = 120) private String contactName;
    @Column(name = "contact_email", length = 254) private String contactEmail;
    @Column(name = "contact_phone", length = 40) private String contactPhone;
    @Column(length = 255) private String website;
    @Column(nullable = false, length = 2000) private String message;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 16) private ConsultationStatus status;
    @Version private Long version;
    @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;
    @Column(name = "consulted_at") private Instant consultedAt;
    @Column(name = "consulted_by") private UUID consultedBy;

    protected ConsultationRequest() { }

    public ConsultationRequest(String enterpriseName, String contactName, String contactEmail,
            String contactPhone, String website, String message) {
        id = UUID.randomUUID();
        this.enterpriseName = enterpriseName;
        this.contactName = contactName;
        this.contactEmail = contactEmail;
        this.contactPhone = contactPhone;
        this.website = website;
        this.message = message;
        status = ConsultationStatus.PENDING;
        createdAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
        updatedAt = createdAt;
    }

    public void markConsulted(UUID actorId) {
        status = ConsultationStatus.CONSULTED;
        consultedBy = actorId;
        consultedAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
        updatedAt = consultedAt;
    }

    public UUID getId() { return id; }
    public String getEnterpriseName() { return enterpriseName; }
    public String getContactName() { return contactName; }
    public String getContactEmail() { return contactEmail; }
    public String getContactPhone() { return contactPhone; }
    public String getWebsite() { return website; }
    public String getMessage() { return message; }
    public ConsultationStatus getStatus() { return status; }
    public Long getVersion() { return version; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant getConsultedAt() { return consultedAt; }
    public UUID getConsultedBy() { return consultedBy; }
}
