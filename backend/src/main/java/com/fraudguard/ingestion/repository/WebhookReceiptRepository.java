package com.fraudguard.ingestion.repository;

import com.fraudguard.ingestion.entity.SandboxWebhookReceipt;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;
import java.util.Optional;
import java.util.UUID;

public interface WebhookReceiptRepository extends JpaRepository<SandboxWebhookReceipt, UUID> {
    Optional<SandboxWebhookReceipt> findByConnectionIdAndPayloadSha256(UUID connectionId, String payloadSha256);

    @Modifying
    @Query(value = """
            INSERT INTO sandbox_webhook_receipts (id, connection_id, payload_sha256, source_order_id)
            VALUES (:id, :connection, :digest, :orderId)
            ON CONFLICT (connection_id, payload_sha256) DO NOTHING
            """, nativeQuery = true)
    int insertIfAbsent(@Param("id") UUID id, @Param("connection") UUID connection,
                       @Param("digest") String digest, @Param("orderId") long orderId);
}
