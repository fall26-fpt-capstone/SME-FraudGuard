package com.fraudguard.configuration.service;

import com.fraudguard.configuration.dto.RuleConfiguration;
import com.fraudguard.configuration.dto.request.ConfigurationRequests.Samples;
import com.fraudguard.configuration.dto.response.ConfigurationResponses.Row;
import java.util.List;

public interface ConfigurationEvaluator {
    String version();
    List<com.fasterxml.jackson.databind.JsonNode> csvRows(String text);
    void validate(RuleConfiguration definition);
    List<Row> evaluate(RuleConfiguration definition, Samples samples, boolean runRules);
    /** Trusted processing only; caller must encrypt values before persistence and redact HTTP responses. */
    List<Row> evaluateForProcessing(RuleConfiguration definition,Samples samples,boolean runRules);
}
