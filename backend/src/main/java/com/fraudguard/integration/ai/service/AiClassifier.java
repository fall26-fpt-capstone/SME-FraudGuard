package com.fraudguard.integration.ai.service;

import java.util.*;

/** Stateless AI transport; tenant authorization and routing belong to detection. */
public interface AiClassifier {
    record Result(boolean abnormal, String modelVersion) {}

    record Connection(boolean configured, boolean available, String modelVersion) {}

    Connection connection();

    Optional<Result> classify(Map<String, Object> normalized);
}
