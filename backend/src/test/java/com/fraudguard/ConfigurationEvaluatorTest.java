package com.fraudguard;

import com.fasterxml.jackson.databind.*;
import com.fraudguard.configuration.dto.RuleConfiguration;
import com.fraudguard.configuration.dto.RuleConfiguration.*;
import com.fraudguard.configuration.dto.request.ConfigurationRequests.Samples;
import com.fraudguard.configuration.service.impl.ConfigurationEvaluatorImpl;
import org.junit.jupiter.api.Test;
import java.util.*;
import static org.assertj.core.api.Assertions.*;

class ConfigurationEvaluatorTest {
    private final ObjectMapper json=new ObjectMapper().enable(DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);
    private final ConfigurationEvaluatorImpl evaluator=new ConfigurationEvaluatorImpl();
    private RuleConfiguration config() throws Exception {
        return json.readValue("""
            {"fields":[
              {"name":"amount","type":"NUMBER","required":true,"sensitive":false},
              {"name":"mismatch","type":"BOOLEAN","required":true,"sensitive":false},
              {"name":"contact","type":"STRING","required":false,"sensitive":true}],
             "jsonMapping":[
              {"target":"amount","source":"/total","transform":"DECIMAL"},
              {"target":"mismatch","source":"/billing/city","otherSource":"/shipping/city","transform":"DIFFERENT_TEXT"},
              {"target":"contact","source":"/email","transform":"TRIM"}],
             "csvMapping":[
              {"target":"amount","source":"Total","transform":"DECIMAL"},
              {"target":"mismatch","source":"Billing","otherSource":"Shipping","transform":"DIFFERENT_TEXT"},
              {"target":"contact","source":"Email","transform":"TRIM"}],
             "rules":[{"id":"review","name":"Verify recipient","enabled":true,"logic":"AND","conditions":[
              {"field":"amount","operator":"GTE","value":800000},
              {"field":"mismatch","operator":"EQ","value":true}]}]}
            """,RuleConfiguration.class);
    }
    private JsonNode rows(String value) throws Exception { return json.readTree(value); }

    @Test void anyEnabledRuleMatchProducesAbnormalWithoutScores() throws Exception {
        var original = config();
        var large = new Rule("large", "Large order", "Review the order total", true, Logic.AND,
                List.of(new Condition("amount", Operator.GTE, rows("800000"))));
        var mismatch = new Rule("mismatch", "Recipient review", null, true, Logic.AND,
                List.of(new Condition("mismatch", Operator.EQ, rows("true"))));
        var disabled = new Rule("disabled", "Disabled rule", null, false, Logic.AND,
                List.of(new Condition("amount", Operator.HAS_VALUE, null)));
        var definition = new RuleConfiguration(original.fields(), original.jsonMapping(), original.csvMapping(),
                List.of(large, mismatch, disabled));
        var samples = new Samples(0L, Channel.JSON, rows("""
                [{"total":"100000","billing":{"city":"A"},"shipping":{"city":"A"}},
                 {"total":"900000","billing":{"city":"A"},"shipping":{"city":"A"}},
                 {"total":"100000","billing":{"city":"A"},"shipping":{"city":"B"}},
                 {"total":"900000","billing":{"city":"A"},"shipping":{"city":"B"}}]
                """), null, null);
        var results = evaluator.evaluate(definition, samples, true);
        assertThat(results).extracting(r -> r.outcome()).containsExactly("NORMAL", "ABNORMAL", "ABNORMAL", "ABNORMAL");
        assertThat(results).extracting(r -> r.rules().stream().filter(rule -> rule.matched()).count())
                .containsExactly(0L, 1L, 1L, 2L);
        assertThat(results).allSatisfy(row -> assertThat(row.rules()).extracting(rule -> rule.ruleId())
                .doesNotContain("disabled"));
        assertThat(json.writeValueAsString(results)).doesNotContain("score", "points", "severity");

        var renamedDescription = new Rule(large.id(), large.name(), "Different explanatory text", large.enabled(),
                large.logic(), large.conditions());
        var metadataOnlyEdit = new RuleConfiguration(original.fields(), original.jsonMapping(), original.csvMapping(),
                List.of(renamedDescription, mismatch, disabled));
        assertThat(evaluator.evaluate(metadataOnlyEdit, samples, true)).isEqualTo(results);
    }

    @Test void jsonAndCsvShareDecimalBoundaryAndAddressComparisonSemantics() throws Exception {
        var definition=config();
        var jsonRows=rows("""
            [{"total":"799999.99","billing":{"city":"A"},"shipping":{"city":"B"}},
             {"total":"800000.00","billing":{"city":"A"},"shipping":{"city":"B"}},
             {"total":"800000.01","billing":{"city":"A"},"shipping":{"city":"B"}},
             {"total":"900000","billing":{"city":"  Ho  Chi Minh "},"shipping":{"city":"ho chi minh"}}]
            """);
        var a=evaluator.evaluate(definition,new Samples(0L,Channel.JSON,jsonRows,null,null),true);
        var b=evaluator.evaluate(definition,new Samples(0L,Channel.CSV,null,
                "Total,Billing,Shipping,Email\r\n799999.99,A,B,\r\n800000.00,A,B,\r\n800000.01,A,B,\r\n900000,  Ho  Chi Minh ,ho chi minh,\r\n",null),true);
        assertThat(a).extracting(r -> r.outcome()).containsExactly("NORMAL","ABNORMAL","ABNORMAL","NORMAL");
        assertThat(b).extracting(r -> r.outcome()).containsExactlyElementsOf(a.stream().map(r -> r.outcome()).toList());
        assertThat(a.get(1).normalized().get("amount")).isEqualTo(new java.math.BigDecimal("800000.00"));
    }
    @Test void missingOptionalValuesNeverMatchOrdinaryNegativeComparisons() throws Exception {
        var original=config();
        for (Operator op: List.of(Operator.NE,Operator.NOT_IN,Operator.HAS_NO_VALUE)) {
            JsonNode value=op==Operator.HAS_NO_VALUE ? null : op==Operator.NOT_IN ? rows("[\"x\"]") : rows("\"x\"");
            var definition=new RuleConfiguration(original.fields(),original.jsonMapping(),original.csvMapping(),List.of(
                    new Rule("r","Optional",null,true,Logic.AND,List.of(new Condition("contact",op,value)))));
            var result=evaluator.evaluate(definition,new Samples(0L,Channel.JSON,
                    rows("[{\"total\":\"1\",\"billing\":{\"city\":\"A\"},\"shipping\":{\"city\":\"A\"}}]"),null,null),true);
            assertThat(result.getFirst().outcome()).isEqualTo(op==Operator.HAS_NO_VALUE ? "ABNORMAL":"NORMAL");
        }
    }
    @Test void csvQuotesNewlinesAndSensitiveValuesAreHandledWithoutEchoingRawData() throws Exception {
        var result=evaluator.evaluate(config(),new Samples(0L,Channel.CSV,null,
                "\uFEFFTotal,Billing,Shipping,Email\n800000,\"City, A\",B,\"private\ncontact\"\n",null),true);
        assertThat(result.getFirst().outcome()).isEqualTo("ABNORMAL");
        assertThat(result.getFirst().normalized().get("contact")).isEqualTo("[REDACTED]");
        assertThat(json.writeValueAsString(result)).doesNotContain("private");
    }
    @Test void invalidRowsAreReportedIndividuallyWithoutSuppressingValidRows() throws Exception {
        var result=evaluator.evaluate(config(),new Samples(0L,Channel.JSON,rows("""
            [{"total":"oops","billing":{"city":"A"},"shipping":{"city":"B"}},
             {"total":"800000","billing":{"city":"A"},"shipping":{"city":"B"}},
             {"billing":{"city":"A"},"shipping":{"city":"B"}}]
            """),null,null),true);
        assertThat(result).extracting(r -> r.outcome()).containsExactly("INVALID","ABNORMAL","INVALID");
        assertThat(result.getFirst().error()).contains("/total -> amount").doesNotContain("oops");
    }
    @Test void malformedCsvAndMissingColumnsFailBeforeEvaluation() throws Exception {
        for (String csv: List.of("Total,Total\n1,2", "Total,Billing,Shipping,Email\n\"1,A,B,x",
                "Total,Billing,Shipping,Email\n\"1\"x,A,B,x", "Total,Billing,Shipping,Email\n1,A,B", "Total\n1")) {
            assertThatThrownBy(() -> evaluator.evaluate(config(),new Samples(0L,Channel.CSV,null,csv,null),true))
                    .isInstanceOf(org.springframework.web.server.ResponseStatusException.class);
        }
    }
    @Test void undeclaredFieldsWrongTypesAndNestedGroupsAreRejected() throws Exception {
        var original=config();
        var invalid=new RuleConfiguration(original.fields(),original.jsonMapping(),original.csvMapping(),List.of(
                new Rule("r","Wrong",null,true,Logic.AND,List.of(new Condition("unknown",Operator.EQ,rows("1"))))));
        assertThatThrownBy(() -> evaluator.validate(invalid)).hasMessageContaining("undeclared");
        var wrongType=new RuleConfiguration(original.fields(),original.jsonMapping(),original.csvMapping(),List.of(
                new Rule("r","Wrong",null,true,Logic.AND,List.of(new Condition("mismatch",Operator.GT,rows("true"))))));
        assertThatThrownBy(() -> evaluator.validate(wrongType)).hasMessageContaining("Ordering");
        assertThatThrownBy(() -> json.readValue("{\"conditions\":[],\"children\":[]}",Rule.class)).isInstanceOf(Exception.class);
    }
    @Test void utcInstantsCompareAcrossOffsetsAndLocalTimesAreInvalid() throws Exception {
        var definition=new RuleConfiguration(List.of(new Field("at",DataType.INSTANT,true,false,null)),
                List.of(new Binding("at","/at",Transform.ISO_INSTANT,null)),List.of(new Binding("at","At",Transform.ISO_INSTANT,null)),
                List.of(new Rule("time","Time",null,true,Logic.AND,List.of(new Condition("at",Operator.EQ,rows("\"2026-12-04T00:00:00Z\""))))));
        var result=evaluator.evaluate(definition,new Samples(0L,Channel.JSON,
                rows("[{\"at\":\"2026-12-04T07:00:00+07:00\"},{\"at\":\"2026-12-04T07:00:00\"}]"),null,null),true);
        assertThat(result).extracting(r -> r.outcome()).containsExactly("ABNORMAL","INVALID");
    }
    @Test void rawJsonDecimalsRetainAllPermittedDigits() throws Exception {
        var request=new ObjectMapper().readValue("""
            {"version":0,"channel":"JSON","rows":[{"total":99999999999999999999.12345678,
             "billing":{"city":"A"},"shipping":{"city":"B"}}]}
            """,Samples.class);
        assertThat(evaluator.evaluate(config(),request,true).getFirst().normalized().get("amount"))
                .isEqualTo(new java.math.BigDecimal("99999999999999999999.12345678"));
    }
    @Test void allRulesRunAndDisabledRulesDoNotChangeTheResult() throws Exception {
        var base=config();
        var rules=new ArrayList<>(base.rules());
        rules.add(new Rule("either","Alternative",null,true,Logic.OR,List.of(
                new Condition("amount",Operator.LT,rows("1")),new Condition("mismatch",Operator.EQ,rows("true")))));
        rules.add(new Rule("disabled","Not active",null,false,Logic.AND,List.of(new Condition("amount",Operator.GTE,rows("0")))));
        var definition=new RuleConfiguration(base.fields(),base.jsonMapping(),base.csvMapping(),rules);
        var result=evaluator.evaluate(definition,new Samples(0L,Channel.JSON,
                rows("[{\"total\":\"800000\",\"billing\":{\"city\":\"A\"},\"shipping\":{\"city\":\"B\"}}]"),null,null),true).getFirst();
        assertThat(result.rules()).hasSize(2).allMatch(r -> r.matched());
    }
    @Test void optionalCsvColumnsMayBeAbsentButRequiredColumnsMayNot() throws Exception {
        var result=evaluator.evaluate(config(),new Samples(0L,Channel.CSV,null,"Total,Billing,Shipping\n800000,A,B\n",null),true);
        assertThat(result.getFirst().outcome()).isEqualTo("ABNORMAL");
        assertThat(result.getFirst().normalized()).doesNotContainKey("contact");
        assertThatThrownBy(() -> evaluator.evaluate(config(),new Samples(0L,Channel.CSV,null,"Total,Billing\n800000,A\n",null),true))
                .hasMessageContaining("missing a configured source column");
    }
}
