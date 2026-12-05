package com.fraudguard.workspace.repository;
import com.fraudguard.workspace.entity.WorkspaceHandover;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;
public interface WorkspaceHandoverRepository extends JpaRepository<WorkspaceHandover, UUID> { }
