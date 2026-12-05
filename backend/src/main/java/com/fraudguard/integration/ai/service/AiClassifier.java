package com.fraudguard.integration.ai.service;

import java.util.*;

/** Internal adapter boundary, independent of the not-yet-agreed external AI wire contract. */
public interface AiClassifier {
    record Result(boolean abnormal, String modelVersion) {}

    Optional<Result> classify(Map<String, Object> normalized);
}
