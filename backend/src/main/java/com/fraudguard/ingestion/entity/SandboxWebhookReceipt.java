package com.fraudguard.ingestion.entity;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "sandbox_webhook_receipts")
public class SandboxWebhookReceipt {
    @Id private UUID id;
    @Column(name = "connection_id", nullable = false) private UUID connectionId;
    @Column(name = "payload_sha256", nullable = false, length = 64) private String payloadSha256;
    @Column(name = "source_order_id", nullable = false) private long sourceOrderId;
    @Column(name = "received_at", nullable = false) private Instant receivedAt;

    protected SandboxWebhookReceipt() { }

    public UUID getId() { return id; }
    public long getSourceOrderId() { return sourceOrderId; }
    public Instant getReceivedAt() { return receivedAt; }
}
