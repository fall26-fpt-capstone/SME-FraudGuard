package com.fraudguard.ingestion.repository;

import com.fraudguard.ingestion.entity.IngestionEvent;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface IngestionEventRepository extends JpaRepository<IngestionEvent, UUID> {}
