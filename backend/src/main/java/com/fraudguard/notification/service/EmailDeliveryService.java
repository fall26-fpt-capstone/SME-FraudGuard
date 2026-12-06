package com.fraudguard.notification.service;

import com.fraudguard.notification.dto.response.EmailDeliveryResponse;

import java.util.*;

public interface EmailDeliveryService {
    List<UUID> due();

    void dispatch(UUID id);

    EmailDeliveryResponse status(UUID actor, UUID session, UUID id);

    EmailDeliveryResponse retry(UUID actor, UUID session, UUID id, long version);
}
