package com.fraudguard.common.service;

import com.fraudguard.common.dto.OperationalFailure;

import java.time.Instant;
import java.util.List;

public interface OperationalTelemetry {
    List<OperationalFailure> failures(Instant from, Instant to);

    Instant startedAt();
}
