package com.fraudguard;

import static org.assertj.core.api.Assertions.*;

import com.fraudguard.integration.email.template.FraudGuardMailTemplate;

import org.junit.jupiter.api.Test;

import java.nio.file.*;
import java.util.UUID;

class FraudGuardMailTemplateTest {
    @Test
    void allMailKindsShareTheBrandedLayoutWithTheirOwnContent() throws Exception {
        String setup =
                FraudGuardMailTemplate.setup(
                        "operator@example.fg",
                        "https://app.example.test/setup-password#token=sample");
        String business =
                FraudGuardMailTemplate.business(
                        "ALERT_CREATED",
                        UUID.fromString("00000000-0000-4000-8000-000000000001"),
                        "https://app.example.test/fraud");
        String smoke = FraudGuardMailTemplate.smtpCheck("https://app.example.test/fraud");
        for (String html : new String[] {setup, business, smoke})
            assertThat(html)
                    .contains("max-width:600px", "Fraud", "Guard", "<h1", "#0071e3")
                    .doesNotContain("{{");
        assertThat(business).doesNotContain("Thiết lập mật khẩu", "24 giờ", "setup-password");
        assertThat(smoke)
                .contains("Kiểm tra gửi email", "không chứa mật khẩu")
                .doesNotContain("#token=");
        Files.createDirectories(Path.of("target/email-preview"));
        Files.writeString(Path.of("target/email-preview/smtp-check.html"), smoke);
    }

    @Test
    void eventContentUsesSemanticColorsWhileBrandAndActionStayBlue() throws Exception {
        UUID id=UUID.randomUUID();
        String alert=FraudGuardMailTemplate.business("ALERT_CREATED",id,"https://app.example.test/fraud");
        assertThat(alert).contains("color:#b42318", "Phát hiện giao dịch bất thường",id.toString(),
                "border-top:4px solid #0071e3", "bgcolor=\"#0071e3\"")
                .doesNotContain("ALERT_CREATED", "khẩn cấp", "Đã xác nhận gian lận");
        for(String kind:new String[]{"REPORT_SUBMITTED","CASE_CLOSED","UNKNOWN_EVENT"}){
            String ordinary=FraudGuardMailTemplate.business(kind,id,"https://app.example.test/fraud");
            assertThat(ordinary).doesNotContain("#b42318",kind).contains(id.toString());
        }
        var colors=java.util.Map.of(
                "INVESTIGATOR_ASSIGNED","#175cd3","SELF_INVESTIGATION_STARTED","#175cd3",
                "REPORT_SUBMITTED","#93370d","ADDITIONAL_WORK_REQUESTED","#b42318",
                "FINDINGS_SAVED","#067647","CASE_CLOSED","#067647");
        for(var event:colors.entrySet()){
            String html=FraudGuardMailTemplate.business(event.getKey(),id,"https://app.example.test/fraud");
            assertThat(html).contains("color:"+event.getValue(),"border-top:4px solid #0071e3",
                    "bgcolor=\"#0071e3\"", id.toString()).doesNotContain("khẩn cấp","Đã xác nhận gian lận");
        }
        assertThat(FraudGuardMailTemplate.setup("operator@example.fg","https://app.example.test/setup-password"))
                .doesNotContain("#b42318");
    }

    @Test
    void escapesDynamicTextAndDoesNotExpandInsertedPlaceholders() throws Exception {
        String html =
                FraudGuardMailTemplate.setup(
                        "<b>&\"{{actionUrl}}</b>",
                        "https://app.example.test/setup-password?a=1&b=2");
        assertThat(html)
                .contains("&lt;b&gt;&amp;&quot;{{actionUrl}}&lt;/b&gt;", "?a=1&amp;b=2")
                .doesNotContain("<b>&");
    }
}
