package com.fraudguard.configuration.repository;

import com.fraudguard.configuration.entity.OperatingConfiguration;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface OperatingConfigurationRepository
        extends JpaRepository<OperatingConfiguration, UUID> {}
