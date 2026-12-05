package com.fraudguard.workspace.repository;

import com.fraudguard.workspace.entity.OnboardingDocument;

import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.*;

public interface OnboardingDocumentRepository extends JpaRepository<OnboardingDocument, UUID> {
    Optional<OnboardingDocument> findByIdAndWorkspaceId(UUID id, UUID workspaceId);

    Page<OnboardingDocument> findByWorkspaceIdOrderByUploadedAtDescIdDesc(
            UUID workspaceId, Pageable page);
}
