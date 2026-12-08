package com.fraudguard.auth.service;

import com.fraudguard.auth.dto.request.AccountSetupRequest;
import com.fraudguard.auth.dto.response.*;

import java.util.*;

/** Trusted orchestration boundary: caller authorizes workspace and authority before invoking. */
public interface AccountProvisioningService {
    PersonnelResponse provision(
            UUID actor,
            UUID workspace,
            String workspaceKey,
            String username,
            String name,
            String email,
            Role role,
            String reference,
            String requester);

    PersonnelResponse get(UUID workspace, UUID account);

    List<PersonnelResponse> list(UUID workspace);

    List<AccountHistoryResponse> history(UUID workspace, UUID account);

    PersonnelResponse change(
            UUID actor,
            UUID workspace,
            UUID account,
            long version,
            Role role,
            boolean lock,
            String reference);

    PersonnelResponse unlock(UUID actor, UUID workspace, UUID account, long version, String reference);
    PersonnelResponse delete(UUID actor, UUID workspace, UUID account, long version, String reference, java.time.Instant now);

    PersonnelResponse updatePermissions(UUID actor, UUID workspace, UUID account, long version);

    PersonnelResponse replaceAdministrator(
            UUID actor,
            UUID workspace,
            String workspaceKey,
            UUID previous,
            long version,
            String username,
            String name,
            String email,
            String reference);

    PersonnelResponse requestSetup(UUID actor, UUID workspace, UUID account, long version);

    PersonnelResponse deliverSetup(UUID actor, UUID workspace, UUID account, long version);

    AccountSetupResponse completeSetup(AccountSetupRequest request);
}
