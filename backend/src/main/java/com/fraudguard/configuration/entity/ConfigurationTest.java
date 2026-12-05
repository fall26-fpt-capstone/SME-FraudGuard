package com.fraudguard.configuration.entity;

import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.util.UUID;
import java.time.Instant;

@Entity @Table(name = "configuration_tests")
public class ConfigurationTest {
    @Id private UUID id;
    private UUID workspaceId;
    private Instant createdAt;
    @JdbcTypeCode(SqlTypes.JSON) @Column(nullable=false, columnDefinition="jsonb") private String receipt;
    protected ConfigurationTest() { }
    public ConfigurationTest(UUID id, UUID workspace, String receipt) {
        this.id = id; workspaceId = workspace; this.receipt = receipt;
        createdAt = Instant.now();
    }
    public UUID getId() { return id; }
    public UUID getWorkspaceId() { return workspaceId; }
    public String getReceipt() { return receipt; }
}
