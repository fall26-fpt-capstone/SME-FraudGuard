package com.fraudguard.configuration.repository;

import com.fraudguard.configuration.entity.ConfigurationApplicationEvent;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface ConfigurationApplicationEventRepository
        extends JpaRepository<ConfigurationApplicationEvent, UUID> {
    Page<ConfigurationApplicationEvent> findByApplicationIdOrderByApplicationVersionAscIdAsc(
            UUID applicationId, Pageable page);
}
