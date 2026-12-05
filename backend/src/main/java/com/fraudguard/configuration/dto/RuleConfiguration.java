package com.fraudguard.configuration.dto;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.annotation.JsonDeserialize;
import java.util.List;

public record RuleConfiguration(List<Field> fields, List<Binding> jsonMapping,
                                List<Binding> csvMapping, List<Rule> rules) implements ConfigurationInput {
    public enum DataType { STRING, NUMBER, BOOLEAN, INSTANT }
    public enum Channel { JSON, CSV }
    public enum Transform { IDENTITY, TRIM, UPPERCASE, DECIMAL, BOOLEAN, ISO_INSTANT, DIFFERENT_TEXT }
    public enum Logic { AND, OR }
    public enum Operator { EQ, NE, GT, GTE, LT, LTE, IN, NOT_IN, HAS_VALUE, HAS_NO_VALUE }
    public record Field(String name, DataType type, @JsonProperty(required=true) Boolean required,
                        @JsonProperty(required=true) Boolean sensitive, String description)
            implements ConfigurationInput { }
    // JSON sources are RFC 6901 pointers; CSV sources are exact column names.
    public record Binding(String target, String source, Transform transform, String otherSource)
            implements ConfigurationInput { }
    public record Rule(String id, String name, String description, boolean enabled, Logic logic,
                       List<Condition> conditions) implements ConfigurationInput { }
    public record Condition(String field, Operator operator,
                            @JsonDeserialize(using=ExactJsonNodeDeserializer.class) JsonNode value) implements ConfigurationInput { }
}
