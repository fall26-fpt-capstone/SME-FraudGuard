package com.fraudguard.integration.ai.service.impl;

import com.fraudguard.integration.ai.service.AiClassifier;

import org.springframework.stereotype.Service;

import java.util.*;

@Service
public class UnavailableAiClassifier implements AiClassifier {
    public Optional<Result> classify(Map<String, Object> normalized) {
        return Optional.empty();
    }
}
