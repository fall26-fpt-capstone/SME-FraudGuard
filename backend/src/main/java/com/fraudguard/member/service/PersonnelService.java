package com.fraudguard.member.service;

import com.fraudguard.auth.dto.response.PersonnelResponse;
import com.fraudguard.member.dto.request.PersonnelRequests.*;

import java.util.*;

public interface PersonnelService {
    List<PersonnelResponse> list(UUID actor, UUID session, UUID workspace);

    List<com.fraudguard.auth.dto.response.AccountHistoryResponse> history(
            UUID actor, UUID session, UUID workspace, UUID member);

    PersonnelResponse replaceAdministrator(
            UUID actor, UUID session, UUID workspace, ReplaceAdministrator request);

    PersonnelResponse create(UUID actor, UUID session, UUID workspace, Create request);

    PersonnelResponse change(UUID actor, UUID session, UUID workspace, UUID member, Change request);

    PersonnelResponse unlock(UUID actor, UUID session, UUID workspace, UUID member, Lifecycle request);
    PersonnelResponse delete(UUID actor, UUID session, UUID workspace, UUID member, Lifecycle request);

    PersonnelResponse setup(
            UUID actor,
            UUID session,
            UUID workspace,
            UUID member,
            Version request,
            boolean deliver);

    Set<String> grants(UUID actor, UUID session, UUID workspace, UUID member);

    Set<String> grants(UUID actor, UUID session, UUID workspace, UUID member, Grants request);

    Set<String> permittedFields(UUID actor, UUID session, UUID workspace);
}
