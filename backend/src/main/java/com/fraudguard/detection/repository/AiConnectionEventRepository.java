package com.fraudguard.detection.repository;

import com.fraudguard.detection.entity.AiConnectionEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface AiConnectionEventRepository extends JpaRepository<AiConnectionEvent, UUID> {}
