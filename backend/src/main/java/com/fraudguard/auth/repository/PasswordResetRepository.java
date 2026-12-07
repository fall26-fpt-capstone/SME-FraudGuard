package com.fraudguard.auth.repository;

import com.fraudguard.auth.entity.PasswordResetChallenge;

import org.springframework.data.jpa.repository.*;

import java.util.*;

public interface PasswordResetRepository extends JpaRepository<PasswordResetChallenge, UUID> {
    @Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from PasswordResetChallenge r where r.accountId=:id")
    Optional<PasswordResetChallenge> forUpdate(UUID id);

    @Query("select r.accountId from PasswordResetChallenge r where r.tokenHash=:hash")
    Optional<UUID> accountForToken(String hash);
}
