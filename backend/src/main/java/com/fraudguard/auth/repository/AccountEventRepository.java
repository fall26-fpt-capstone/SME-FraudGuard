package com.fraudguard.auth.repository;

import com.fraudguard.auth.entity.AccountEvent;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface AccountEventRepository extends JpaRepository<AccountEvent, UUID> {
    java.util.List<AccountEvent> findByWorkspaceIdAndAccountIdOrderByOccurredAtDescIdDesc(
            UUID workspaceId, UUID accountId);
}
