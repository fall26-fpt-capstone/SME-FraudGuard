package com.fraudguard.member.entity;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "member_field_permissions")
public class FieldPermission {
    @Id private UUID id;
    private UUID workspaceId;
    private UUID accountId;

    @Column(length = 64)
    private String fieldName;

    private UUID grantedBy;
    private Instant grantedAt;

    protected FieldPermission() {}

    public FieldPermission(UUID workspace, UUID account, String field, UUID actor, Instant now) {
        id = UUID.randomUUID();
        workspaceId = workspace;
        accountId = account;
        fieldName = field;
        grantedBy = actor;
        grantedAt = now;
    }

    public String getFieldName() {
        return fieldName;
    }
}
