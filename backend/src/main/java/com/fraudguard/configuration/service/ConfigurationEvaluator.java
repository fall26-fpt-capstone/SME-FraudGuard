package com.fraudguard.configuration.service;

import com.fraudguard.configuration.dto.RuleConfiguration;
import com.fraudguard.configuration.dto.request.ConfigurationRequests.Samples;
import com.fraudguard.configuration.dto.response.ConfigurationResponses.Row;
import java.util.List;

public interface ConfigurationEvaluator {
    String version();
    void validate(RuleConfiguration definition);
    List<Row> evaluate(RuleConfiguration definition, Samples samples, boolean runRules);
}
