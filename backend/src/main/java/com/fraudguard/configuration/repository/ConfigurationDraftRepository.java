package com.fraudguard.configuration.repository;
import com.fraudguard.configuration.entity.ConfigurationDraft;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;
public interface ConfigurationDraftRepository extends JpaRepository<ConfigurationDraft,UUID> { }
