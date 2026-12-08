package com.fraudguard.ingestion.repository;
import com.fraudguard.ingestion.entity.MerchantConnection;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.*;
import java.util.*;
public interface MerchantConnectionRepository extends JpaRepository<MerchantConnection, UUID> {
    Page<MerchantConnection> findByWorkspaceIdOrderByCreatedAtDescIdDesc(UUID workspace, Pageable page);
    Optional<MerchantConnection> findByIdAndWorkspaceId(UUID id, UUID workspace);
    boolean existsByWorkspaceIdAndSourceUrl(UUID workspace, String sourceUrl);
    @Query("select c.workspaceId from MerchantConnection c where c.id=:id")
    Optional<UUID> workspaceForConnection(UUID id);
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from MerchantConnection c where c.id=:id")
    Optional<MerchantConnection> findForUpdate(UUID id);
}
