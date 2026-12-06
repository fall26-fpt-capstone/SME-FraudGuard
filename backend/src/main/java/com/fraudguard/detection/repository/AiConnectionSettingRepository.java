package com.fraudguard.detection.repository;

import com.fraudguard.detection.entity.AiConnectionSetting;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;

public interface AiConnectionSettingRepository extends JpaRepository<AiConnectionSetting, UUID> {}
