package com.fraudguard.member.repository;

import com.fraudguard.member.entity.FieldPermission;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface FieldPermissionRepository extends JpaRepository<FieldPermission, UUID> {
    List<FieldPermission> findByWorkspaceIdAndAccountId(UUID workspaceId, UUID accountId);

    void deleteByWorkspaceIdAndAccountId(UUID workspaceId, UUID accountId);
}
