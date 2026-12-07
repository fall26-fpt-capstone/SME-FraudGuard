package com.fraudguard.auth.service;

import com.fraudguard.auth.dto.request.PasswordRecoveryRequests.*;

import java.util.*;

public interface PasswordRecoveryService {
    void request(Forgot request);

    void reset(Reset request);

    List<UUID> due();

    void dispatch(UUID mailId);
}
