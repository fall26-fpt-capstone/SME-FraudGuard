package com.fraudguard.workspace.dto.response;

import com.fraudguard.auth.dto.response.PersonnelResponse;

public record WorkspaceProvisioned(WorkspaceResponse enterprise, PersonnelResponse administrator) {}
