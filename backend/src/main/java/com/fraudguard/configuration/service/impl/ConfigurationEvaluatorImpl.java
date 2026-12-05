package com.fraudguard.configuration.service.impl;

import com.fasterxml.jackson.core.JsonPointer;
import com.fasterxml.jackson.databind.*;
import com.fasterxml.jackson.databind.node.*;
import com.fraudguard.configuration.dto.RuleConfiguration;
import com.fraudguard.configuration.dto.RuleConfiguration.*;
import com.fraudguard.configuration.dto.request.ConfigurationRequests.Samples;
import com.fraudguard.configuration.dto.response.ConfigurationResponses.*;
import com.fraudguard.configuration.service.ConfigurationEvaluator;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;

@Service
public class ConfigurationEvaluatorImpl implements ConfigurationEvaluator {
    public String version() { return "flat-rules-v1"; }
    public List<JsonNode> csvRows(String text) {
        if(text==null || text.length()>MAX_TEXT)throw bad("Provide bounded CSV text");
        var rows=csv(text);if(rows.size()>MAX_ROWS)throw bad("Provide 1-200 rows");return rows;
    }
    private static final int MAX_ROWS = 200;
    private static final int MAX_TEXT = 262144;

    public void validate(RuleConfiguration config) {
        if (config == null || config.fields() == null || config.fields().isEmpty() || config.fields().size() > 100
                || config.rules() == null || config.rules().isEmpty() || config.rules().size() > 100) {
            throw bad("Provide 1-100 fields and rules");
        }
        Map<String,Field> fields = new LinkedHashMap<>();
        for (Field f : config.fields()) {
            if (f == null || f.name() == null || !f.name().matches("[A-Za-z_][A-Za-z0-9_]{0,63}")
                    || f.type() == null || f.required() == null || f.sensitive() == null
                    || tooLong(f.description(), 1000) || fields.put(f.name(), f) != null) {
                throw bad("Invalid or duplicate field definition");
            }
        }
        validateBindings(config.jsonMapping(), fields, true);
        validateBindings(config.csvMapping(), fields, false);
        Set<String> ids = new HashSet<>();
        boolean enabled = false;
        for (Rule rule : config.rules()) {
            if (rule == null || !text(rule.id(),64) || !ids.add(rule.id()) || !text(rule.name(),120)
                    || tooLong(rule.description(),2000) || rule.logic() == null || rule.conditions() == null
                    || rule.conditions().isEmpty() || rule.conditions().size() > 30) { throw bad("Invalid rule definition"); }
            enabled |= rule.enabled();
            for (Condition c : rule.conditions()) {
                if (c == null || c.operator() == null || !fields.containsKey(c.field())) { throw bad("Rule references an undeclared field"); }
                DataType type = fields.get(c.field()).type();
                if (c.operator() == Operator.HAS_VALUE || c.operator() == Operator.HAS_NO_VALUE) {
                    if (c.value() != null && !c.value().isNull()) { throw bad("Empty-value operators do not take a value"); }
                } else if (c.operator() == Operator.IN || c.operator() == Operator.NOT_IN) {
                    if (c.value() == null || !c.value().isArray() || c.value().isEmpty() || c.value().size() > 100) {
                        throw bad("List operators require 1-100 typed values");
                    }
                    c.value().forEach(value -> typed(value, type));
                } else {
                    if (Set.of(Operator.GT,Operator.GTE,Operator.LT,Operator.LTE).contains(c.operator())
                            && type != DataType.NUMBER && type != DataType.INSTANT) { throw bad("Ordering requires a number or instant"); }
                    typed(c.value(), type);
                }
            }
        }
        if (!enabled) { throw bad("At least one rule must be enabled"); }
    }

    private void validateBindings(List<Binding> bindings, Map<String,Field> fields, boolean json) {
        if (bindings == null || bindings.size() != fields.size()) { throw bad("Map every declared field once per channel"); }
        Set<String> targets = new HashSet<>();
        for (Binding b : bindings) {
            if (b == null || !fields.containsKey(b.target()) || !targets.add(b.target()) || !text(b.source(),200)
                    || b.transform() == null) { throw bad("Invalid or duplicate mapping target"); }
            sourcePath(b.source(),json);
            DataType type = fields.get(b.target()).type();
            boolean compatible = switch (b.transform()) {
                case IDENTITY -> true;
                case TRIM, UPPERCASE -> type == DataType.STRING;
                case DECIMAL -> type == DataType.NUMBER;
                case BOOLEAN, DIFFERENT_TEXT -> type == DataType.BOOLEAN;
                case ISO_INSTANT -> type == DataType.INSTANT;
            };
            if (!compatible) { throw bad("Transform does not match target field type"); }
            if (b.transform() == Transform.DIFFERENT_TEXT) {
                if (!text(b.otherSource(),200)) { throw bad("Text comparison needs two sources"); }
                sourcePath(b.otherSource(),json);
            } else if (b.otherSource() != null) { throw bad("Unexpected second mapping source"); }
        }
    }

    private void sourcePath(String value, boolean json) {
        if (json) {
            if (!value.startsWith("/") || java.util.regex.Pattern.compile("~(?![01])").matcher(value).find()) { throw bad("JSON sources must be RFC 6901 pointers"); }
            try { JsonPointer.compile(value); } catch (IllegalArgumentException e) { throw bad("Invalid JSON pointer"); }
        } else if (!value.equals(value.strip()) || value.indexOf('\n') >= 0 || value.indexOf('\r') >= 0) {
            throw bad("CSV source must be an exact nonblank column name");
        }
    }

    public List<Row> evaluate(RuleConfiguration config, Samples request, boolean runRules) {
        return evaluate(config,request,runRules,true);
    }
    public List<Row> evaluateForProcessing(RuleConfiguration config,Samples request,boolean runRules) {
        return evaluate(config,request,runRules,false);
    }
    private List<Row> evaluate(RuleConfiguration config,Samples request,boolean runRules,boolean redact) {
        validate(config);
        if (request == null || request.channel() == null) { throw bad("Select a sample channel"); }
        List<JsonNode> rows;
        if (request.channel() == Channel.JSON) {
            if (request.csv() != null || request.rows() == null || !request.rows().isArray()
                    || request.rows().toString().length() > MAX_TEXT) { throw bad("Provide a bounded JSON array only"); }
            rows = new ArrayList<>(); request.rows().forEach(rows::add);
        } else {
            if (request.rows() != null || request.csv() == null || request.csv().length() > MAX_TEXT) { throw bad("Provide bounded CSV text only"); }
            rows = csv(request.csv());
            Set<String> columns = new HashSet<>(); rows.getFirst().fieldNames().forEachRemaining(columns::add);
            Set<String> required = new HashSet<>(); config.fields().stream().filter(Field::required).forEach(f -> required.add(f.name()));
            for (Binding b : config.csvMapping()) {
                if (required.contains(b.target()) && (!columns.contains(b.source()) || b.otherSource() != null && !columns.contains(b.otherSource()))) {
                    throw bad("CSV is missing a configured source column");
                }
            }
        }
        if (rows.isEmpty() || rows.size() > MAX_ROWS) { throw bad("Provide 1-200 sample rows"); }
        if (request.expected() != null && request.expected().size() != rows.size()) { throw bad("Expected outcomes must align with sample rows"); }
        Map<String,Field> fields = new LinkedHashMap<>(); config.fields().forEach(f -> fields.put(f.name(),f));
        List<Row> result = new ArrayList<>();
        for (int i=0; i<rows.size(); i++) {
            Map<String,Object> normalized = new LinkedHashMap<>();
            String error = null;
            JsonNode source = rows.get(i);
            if (!source.isObject()) { error = "Sample row must be an object"; }
            else for (Binding b : request.channel() == Channel.JSON ? config.jsonMapping() : config.csvMapping()) {
                Field field = fields.get(b.target());
                try {
                    JsonNode node = source(source,b.source(),request.channel());
                    JsonNode second = b.otherSource() == null ? null : source(source,b.otherSource(),request.channel());
                    if (empty(node) || b.transform() == Transform.DIFFERENT_TEXT && empty(second)) {
                        if (field.required()) { throw bad("Required source value is missing"); }
                        continue;
                    }
                    normalized.put(b.target(), convert(node,second,field.type(),b.transform()));
                } catch (ResponseStatusException ex) {
                    error = "Mapping " + b.source() + " -> " + b.target() + ": " + ex.getReason(); break;
                }
            }
            List<RuleResult> rules = new ArrayList<>();
            if (error == null && runRules) for (Rule rule : config.rules()) {
                if (!rule.enabled()) continue;
                List<ConditionResult> conditions = rule.conditions().stream().map(c ->
                        new ConditionResult(c.field(),c.operator().name(),matches(c, normalized.get(c.field()),fields.get(c.field()).type()))).toList();
                boolean matched = rule.logic() == Logic.AND ? conditions.stream().allMatch(ConditionResult::matched)
                        : conditions.stream().anyMatch(ConditionResult::matched);
                rules.add(new RuleResult(rule.id(),rule.name(),matched,conditions));
            }
            Map<String,Object> safe = new LinkedHashMap<>();
            normalized.forEach((key,value) -> safe.put(key,redact && fields.get(key).sensitive() ? "[REDACTED]" : value));
            result.add(new Row(i+1,error != null ? "INVALID" : !runRules ? "VALID" : rules.stream().anyMatch(RuleResult::matched)
                    ? "ABNORMAL" : "NORMAL",safe,rules,error));
        }
        return result;
    }

    private JsonNode source(JsonNode source, String path, Channel channel) {
        return channel == Channel.JSON ? source.at(path) : source.path(path);
    }
    private boolean empty(JsonNode node) { return node == null || node.isMissingNode() || node.isNull() || node.isTextual() && node.textValue().isBlank(); }
    private Object convert(JsonNode node, JsonNode second, DataType type, Transform transform) {
        JsonNode converted = switch (transform) {
            case IDENTITY -> node;
            case TRIM -> TextNode.valueOf(string(node).strip());
            case UPPERCASE -> TextNode.valueOf(string(node).strip().toUpperCase(Locale.ROOT));
            case DECIMAL -> {
                String value = node.isTextual() ? node.textValue().strip() : node.asText();
                if (!value.matches("-?(0|[1-9][0-9]*)(\\.[0-9]+)?") || value.length() > 40) { throw bad("Expected canonical decimal without separators"); }
                yield DecimalNode.valueOf(new BigDecimal(value));
            }
            case BOOLEAN -> {
                if (node.isBoolean()) yield node;
                String value=string(node).strip();
                if (!value.equals("true") && !value.equals("false")) { throw bad("Expected true or false"); }
                yield BooleanNode.valueOf(value.equals("true"));
            }
            case ISO_INSTANT -> TextNode.valueOf(instant(string(node)).toString());
            case DIFFERENT_TEXT -> BooleanNode.valueOf(!canonical(string(node)).equals(canonical(string(second))));
        };
        return typed(converted,type);
    }
    private String canonical(String text) { return text.strip().replaceAll("(?U)\\s+"," ").toLowerCase(Locale.ROOT); }
    private String string(JsonNode node) {
        if (node == null || !node.isTextual() || node.textValue().length() > 2000) { throw bad("Expected text up to 2000 characters"); }
        return node.textValue();
    }
    private Instant instant(String value) {
        try { return OffsetDateTime.parse(value).toInstant(); }
        catch (DateTimeException e) { throw bad("Expected ISO 8601 timestamp with an explicit offset"); }
    }
    private Object typed(JsonNode node, DataType type) {
        if (empty(node)) { throw bad("Condition value must be nonempty and typed"); }
        return switch (type) {
            case STRING -> string(node);
            case BOOLEAN -> { if (!node.isBoolean()) throw bad("Expected boolean"); yield node.booleanValue(); }
            case INSTANT -> instant(string(node));
            case NUMBER -> {
                if (!node.isNumber()) { throw bad("Expected number"); }
                BigDecimal value=node.decimalValue();
                if (value.precision() > 28 || Math.abs(value.scale()) > 8) { throw bad("Number exceeds precision 28 or scale 8"); }
                yield value;
            }
        };
    }
    private boolean matches(Condition c, Object actual, DataType type) {
        if (c.operator() == Operator.HAS_VALUE) return actual != null;
        if (c.operator() == Operator.HAS_NO_VALUE) return actual == null;
        if (actual == null) return false;
        if (c.operator() == Operator.IN || c.operator() == Operator.NOT_IN) {
            boolean found=false;
            for (JsonNode item : c.value()) { if (compare(actual,typed(item,type)) == 0) { found=true; break; } }
            return c.operator() == Operator.IN ? found : !found;
        }
        int cmp=compare(actual,typed(c.value(),type));
        return switch (c.operator()) {
            case EQ -> cmp==0; case NE -> cmp!=0; case GT -> cmp>0; case GTE -> cmp>=0;
            case LT -> cmp<0; case LTE -> cmp<=0; default -> false;
        };
    }
    private int compare(Object a, Object b) {
        if (a instanceof BigDecimal x) return x.compareTo((BigDecimal)b);
        if (a instanceof Instant x) return x.compareTo((Instant)b);
        return a.equals(b) ? 0 : 1;
    }

    private List<JsonNode> csv(String input) {
        if (input.startsWith("\uFEFF")) input=input.substring(1);
        List<List<String>> records=new ArrayList<>(); List<String> row=new ArrayList<>();
        StringBuilder cell=new StringBuilder(); boolean quoted=false, closed=false;
        for (int i=0;i<input.length();i++) {
            char c=input.charAt(i);
            if (quoted) {
                if (c=='"') {
                    if (i+1<input.length() && input.charAt(i+1)=='"') { cell.append('"'); i++; }
                    else { quoted=false; closed=true; }
                } else cell.append(c);
            } else if (c=='"') {
                if (!cell.isEmpty() || closed) throw bad("Malformed CSV quote");
                quoted=true;
            } else if (c==',' || c=='\n' || c=='\r') {
                row.add(cell.toString()); cell.setLength(0); closed=false;
                if (c!=',') {
                    if (c=='\r' && i+1<input.length() && input.charAt(i+1)=='\n') i++;
                    records.add(row); row=new ArrayList<>();
                    if (records.size()>MAX_ROWS+1) throw bad("Too many CSV rows");
                }
            } else {
                if (closed) throw bad("Unexpected characters after CSV quote");
                cell.append(c);
            }
        }
        if (quoted) throw bad("Unclosed CSV quote");
        if (!cell.isEmpty() || closed || !row.isEmpty()) { row.add(cell.toString()); records.add(row); }
        if (records.size()<2) throw bad("CSV requires a header and data rows");
        List<String> header=records.removeFirst();
        if (header.size()>100 || new HashSet<>(header).size()!=header.size()
                || header.stream().anyMatch(s -> !text(s,200) || !s.equals(s.strip()))) throw bad("Invalid or duplicate CSV headers");
        List<JsonNode> result=new ArrayList<>();
        for (List<String> record : records) {
            if (record.size()!=header.size()) throw bad("CSV column count mismatch");
            ObjectNode object=JsonNodeFactory.instance.objectNode();
            for (int i=0;i<header.size();i++) object.put(header.get(i),record.get(i));
            result.add(object);
        }
        return result;
    }
    private boolean text(String value,int max) { return value!=null && !value.isBlank() && value.length()<=max; }
    private boolean tooLong(String value,int max) { return value!=null && value.length()>max; }
    private ResponseStatusException bad(String message) { return new ResponseStatusException(HttpStatus.BAD_REQUEST,message); }
}
