package com.fraudguard.auth.repository;

import com.fraudguard.auth.entity.RecoveryEvent;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface RecoveryEventRepository extends JpaRepository<RecoveryEvent, UUID> {}
