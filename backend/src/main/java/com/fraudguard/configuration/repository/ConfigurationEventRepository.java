package com.fraudguard.configuration.repository;
import com.fraudguard.configuration.entity.ConfigurationEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;
public interface ConfigurationEventRepository extends JpaRepository<ConfigurationEvent,UUID> { }
