package com.fraudguard.configuration.dto.response;

import com.fraudguard.configuration.dto.RuleConfiguration;
import com.fraudguard.configuration.dto.RuleConfiguration.Channel;
import java.time.Instant;
import java.util.*;

public final class ConfigurationResponses {
    private ConfigurationResponses() { }
    public record Draft(UUID workspaceId, long version, long specificationVersion,
                        RuleConfiguration definition, Instant updatedAt) { }
    public record ConditionResult(String field, String operator, boolean matched) { }
    public record RuleResult(String ruleId, String name, boolean matched, List<ConditionResult> conditions) { }
    public record Row(int row, String outcome, Map<String,Object> normalized, List<RuleResult> rules, String error) { }
    public record Receipt(UUID id, UUID workspaceId, long draftVersion, long specificationVersion, Channel channel,
                          String evaluatorVersion, int total, int errors, int abnormal, int labeled,
                          int mismatches, boolean passed, UUID executedBy, Instant createdAt) { }
    public record Test(Receipt receipt, List<Row> rows) { }
    public record ReceiptPage(List<Receipt> items, int page, int size, long totalElements, int totalPages) { }
    public record Preview(Channel channel, List<Row> rows) { }
    public record Release(UUID id, UUID workspaceId, long number, long draftVersion, long specificationVersion,
                          String evaluatorVersion, RuleConfiguration definition, UUID jsonTestId, UUID csvTestId,
                          String reviewNote, UUID publishedBy, Instant publishedAt,
                          UUID readinessBy, Instant readinessAt, String confirmationReference) { }
    public record ReleasePage(List<Release> items, int page, int size, long totalElements, int totalPages) { }
}
