package com.fraudguard;

import com.fasterxml.jackson.databind.*;
import com.fraudguard.auth.dto.request.LoginRequest;
import com.fraudguard.auth.dto.response.Role;
import com.fraudguard.auth.entity.Account;
import com.fraudguard.auth.repository.AccountRepository;
import com.fraudguard.workspace.entity.*;
import com.fraudguard.workspace.repository.*;
import com.fraudguard.configuration.repository.ConfigurationTestRepository;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.*;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.*;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc(print=MockMvcPrint.NONE)
@ActiveProfiles("test")
@Testcontainers(disabledWithoutDocker=true)
class RuleConfigurationIT {
    private static final String PASSWORD="Synthetic-config-password-123";
    private static final String HASH=new BCryptPasswordEncoder(4).encode(PASSWORD);
    @Container @ServiceConnection
    static final PostgreSQLContainer<?> POSTGRES=new PostgreSQLContainer<>("postgres:16-alpine");
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired AccountRepository accounts;
    @Autowired WorkspaceRepository workspaces;
    @Autowired SpecificationRepository specifications;
    @Autowired StaffAssignmentRepository assignments;
    @Autowired ConfigurationTestRepository receipts;
    private Workspace workspace;
    private String staff,other,admin,sme,operator,setup;
    private UUID staffId;
    private final String definition="""
        {"fields":[{"name":"amount","type":"NUMBER","required":true,"sensitive":false},
                   {"name":"contact","type":"STRING","required":false,"sensitive":true}],
         "jsonMapping":[{"target":"amount","source":"/total","transform":"DECIMAL"},
                        {"target":"contact","source":"/contact","transform":"TRIM"}],
         "csvMapping":[{"target":"amount","source":"Total","transform":"DECIMAL"},
                       {"target":"contact","source":"Contact","transform":"TRIM"}],
         "rules":[{"id":"large","name":"Large payment review","enabled":true,"logic":"AND",
                   "conditions":[{"field":"amount","operator":"GTE","value":800000}]}]}
        """;

    @BeforeEach void prepare() throws Exception {
        String suffix=UUID.randomUUID().toString();
        workspace=workspaces.saveAndFlush(new Workspace("config-"+suffix,"Synthetic config "+suffix,"Synthetic","test@example.test",null));
        specifications.saveAndFlush(new OnboardingSpecification(workspace.getId(),"Synthetic agreed policy","Fields","Review large payments"));
        staff=token(Role.IMPLEMENTATION_STAFF,null,true); staffId=subject(staff);
        other=token(Role.IMPLEMENTATION_STAFF,null,true);
        admin=token(Role.PLATFORM_ADMIN,null,true);
        sme=token(Role.SME_ADMIN,workspace,true);
        operator=token(Role.OPERATOR,workspace,true);
        setup=token(Role.IMPLEMENTATION_STAFF,null,false);
        assignments.saveAndFlush(new StaffAssignment(workspace.getId(),staffId));
    }

    @Test void endToEndPreviewTestReleaseAndReadinessNeverActivateProduction() throws Exception {
        var draft=save(null,definition);
        assertThat(draft.path("version").asInt()).isZero();
        var preview=body(perform(post(path("/preview")),staff,jsonSamples(0)).andExpect(status().isOk()).andReturn());
        assertThat(preview.path("rows").get(1).path("outcome").asText()).isEqualTo("VALID");
        var jt=testJson(0); var ct=testCsv(0);
        assertThat(jt.path("receipt").path("passed").asBoolean()).isTrue();
        assertThat(jt.path("rows").get(1).path("outcome").asText()).isEqualTo("ABNORMAL");
        assertThat(jt.path("rows").get(1).path("normalized").path("contact").asText()).isEqualTo("[REDACTED]");
        String publish=publishBody(0,jt,ct);
        var released=body(perform(post(path("/releases")),staff,publish).andExpect(status().isOk()).andReturn());
        assertThat(released.path("number").asInt()).isEqualTo(1);
        assertThat(released.has("active")).isFalse();
        var repeat=body(perform(post(path("/releases")),staff,publish).andExpect(status().isOk()).andReturn());
        assertThat(repeat.path("id")).isEqualTo(released.path("id"));
        perform(post(path("/releases/"+released.path("id").asText()+"/readiness")),staff,
                "{\"confirmationReference\":\"Synthetic meeting approval reference\",\"reviewed\":true}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.readinessBy").value(staffId.toString()));
        mvc.perform(get(path("/tests/"+jt.path("receipt").path("id").asText())).header("Authorization",bearer(sme)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.rows").doesNotExist());
        for (var receipt:receipts.findAll()) {
            assertThat(receipt.getReceipt()).doesNotContain("SYNTHETIC-PRIVATE", "normalized", "conditions");
        }
    }

    @Test void changingAnyConfigurationInvalidatesTestsAndPreservesImmutableRelease() throws Exception {
        save(null,definition); var jt=testJson(0); var ct=testCsv(0);
        var release=body(perform(post(path("/releases")),staff,publishBody(0,jt,ct)).andExpect(status().isOk()).andReturn());
        save(0L,definition.replace("800000","900000"));
        perform(post(path("/tests")),staff,jsonSamples(0)).andExpect(status().isConflict());
        perform(post(path("/releases")),staff,publishBody(1,jt,ct)).andExpect(status().isConflict());
        mvc.perform(get(path("/releases/"+release.path("id").asText())).header("Authorization",bearer(staff)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.definition.rules[0].conditions[0].value").value(800000));
        perform(post(path("/releases/"+release.path("id").asText()+"/readiness")),staff,
                "{\"confirmationReference\":\"old release\",\"reviewed\":true}").andExpect(status().isConflict());
    }

    @Test void specificationEditsRequireSavingAndRetestingTheDraft() throws Exception {
        save(null,definition);
        var spec=specifications.findById(workspace.getId()).orElseThrow();
        spec.update("Changed specification",null,null); specifications.saveAndFlush(spec);
        perform(post(path("/tests")),staff,jsonSamples(0)).andExpect(status().isConflict());
        save(0L,definition);
        assertThat(testJson(1).path("receipt").path("specificationVersion").asInt()).isEqualTo(1);
    }

    @Test void authorizationAndImmediateAssignmentRevocationProtectSamplesAndConfiguration() throws Exception {
        for (String denied: List.of(admin,sme,operator,setup)) {
            perform(put(path("/draft")),denied,"{\"definition\":"+definition+"}").andExpect(status().isForbidden());
        }
        perform(put(path("/draft")),other,"{\"definition\":"+definition+"}").andExpect(status().isNotFound());
        mvc.perform(get(path("/draft"))).andExpect(status().isUnauthorized());
        save(null,definition);
        mvc.perform(get(path("/draft")).header("Authorization",bearer(admin))).andExpect(status().isOk());
        perform(post(path("/preview")),admin,jsonSamples(0)).andExpect(status().isForbidden());
        var assignment=assignments.findByWorkspaceIdAndStaffId(workspace.getId(),staffId).orElseThrow();
        assignment.remove(); assignments.saveAndFlush(assignment);
        perform(post(path("/tests")),staff,jsonSamples(0)).andExpect(status().isNotFound());
        perform(put(path("/draft")),staff,"{\"version\":0,\"definition\":"+definition+"}").andExpect(status().isNotFound());
    }

    @Test void wrongWorkspaceCannotReadGuessedReceiptsOrReleases() throws Exception {
        save(null,definition); var jt=testJson(0);
        var second=workspaces.saveAndFlush(new Workspace("second-"+UUID.randomUUID(),"Other synthetic enterprise","Synthetic","other@example.test",null));
        String otherSme=token(Role.SME_ADMIN,second,true);
        mvc.perform(get(path("/tests/"+jt.path("receipt").path("id").asText())).header("Authorization",bearer(otherSme)))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/workspaces/"+second.getId()+"/configuration/tests/"+jt.path("receipt").path("id").asText())
                .header("Authorization",bearer(otherSme))).andExpect(status().isNotFound());
    }

    @Test void testsWithErrorsMissingCoverageOrWrongExpectationsCannotPublish() throws Exception {
        save(null,definition); var ct=testCsv(0);
        for (String sample:List.of(
                "{\"version\":0,\"channel\":\"JSON\",\"rows\":[{\"total\":\"10\"}]}",
                "{\"version\":0,\"channel\":\"JSON\",\"rows\":[{\"total\":\"bad\"},{\"total\":\"800000\"}]}",
                jsonSamples(0).replace("\"NORMAL\",\"ABNORMAL\"","\"ABNORMAL\",\"NORMAL\""))) {
            var jt=body(perform(post(path("/tests")),staff,sample).andExpect(status().isOk()).andReturn());
            assertThat(jt.path("receipt").path("passed").asBoolean()).isFalse();
            perform(post(path("/releases")),staff,publishBody(0,jt,ct)).andExpect(status().isConflict());
        }
    }

    @Test void rejectsUnknownPropertiesMalformedInputAndUnsupportedConditions() throws Exception {
        perform(put(path("/draft")),staff,"{\"definition\":"+definition+",\"actorId\":\"fake\"}").andExpect(status().isBadRequest());
        perform(put(path("/draft")),staff,"{\"definition\":"+definition.replace("\"required\":true","\"required\":true,\"unknown\":1")+"}")
                .andExpect(status().isBadRequest());
        perform(put(path("/draft")),staff,"{\"definition\":"+definition.replace(",\"sensitive\":false","")+"}")
                .andExpect(status().isBadRequest());
        perform(put(path("/draft")),staff,"{\"definition\":"+definition.replace("\"sensitive\":false","\"sensitive\":null")+"}")
                .andExpect(status().isBadRequest());
        save(null,definition);
        perform(post(path("/tests")),staff,"{\"version\":0,\"channel\":\"JSON\",\"rows\":[{\"total\":1,\"total\":2}]}")
                .andExpect(status().isBadRequest());
        perform(post(path("/tests")),staff,"{\"version\":0,\"channel\":\"CSV\",\"csv\":\"Total,Contact\\n1\"}")
                .andExpect(status().isBadRequest());
        mvc.perform(get(path("/releases?size=101")).header("Authorization",bearer(staff))).andExpect(status().isBadRequest());
    }

    @Test void concurrentDraftEditsHaveOneWinnerAndOneConflict() throws Exception {
        save(null,definition);
        var start=new CountDownLatch(1);
        try (var pool=Executors.newFixedThreadPool(2)) {
            Callable<Integer> operation=() -> { start.await(); return perform(put(path("/draft")),staff,
                    "{\"version\":0,\"definition\":"+definition+"}").andReturn().getResponse().getStatus(); };
            var first=pool.submit(operation); var second=pool.submit(operation); start.countDown();
            assertThat(List.of(first.get(20,TimeUnit.SECONDS),second.get(20,TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,409);
        }
    }
    @Test void receiptsCannotBeSwappedOrForgedAndPaginationReturnsMetadataOnly() throws Exception {
        save(null,definition); var jt=testJson(0); var ct=testCsv(0);
        perform(post(path("/releases")),staff,publishBody(0,ct,jt)).andExpect(status().isConflict());
        perform(post(path("/releases")),staff,publishBody(0,jt,ct).replace("\"approved\":true","\"approved\":false"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(path("/tests?size=1&page=0")).header("Authorization",bearer(sme)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.items[0].workspaceId").value(workspace.getId().toString()))
                .andExpect(jsonPath("$.items[0].rows").doesNotExist());
        var response=perform(post(path("/tests")),staff,jsonSamples(0).replace("\"expected\":", "\"passed\":true,\"expected\":"))
                .andExpect(status().isBadRequest());
    }

    private JsonNode save(Long version,String definition) throws Exception {
        return body(perform(put(path("/draft")),staff,"{"+(version==null?"":"\"version\":"+version+",")+"\"definition\":"+definition+"}")
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store")).andReturn());
    }
    private String jsonSamples(long version) {
        return "{\"version\":"+version+",\"channel\":\"JSON\",\"rows\":[{\"total\":\"100\"},{\"total\":\"800000\",\"contact\":\"SYNTHETIC-PRIVATE\"}],\"expected\":[\"NORMAL\",\"ABNORMAL\"]}";
    }
    private JsonNode testJson(long version) throws Exception { return body(perform(post(path("/tests")),staff,jsonSamples(version)).andExpect(status().isOk()).andReturn()); }
    private JsonNode testCsv(long version) throws Exception {
        return body(perform(post(path("/tests")),staff,"{\"version\":"+version+",\"channel\":\"CSV\",\"csv\":\"Total,Contact\\n100,\\n800000,SYNTHETIC-PRIVATE\\n\",\"expected\":[\"NORMAL\",\"ABNORMAL\"]}")
                .andExpect(status().isOk()).andReturn());
    }
    private String publishBody(long version,JsonNode jt,JsonNode ct) {
        return "{\"version\":"+version+",\"jsonTestId\":\""+jt.path("receipt").path("id").asText()+"\",\"csvTestId\":\""+ct.path("receipt").path("id").asText()+"\",\"reviewNote\":\"Synthetic review against agreed specification\",\"approved\":true}";
    }
    private ResultActions perform(MockHttpServletRequestBuilder builder,String token,String payload) throws Exception {
        return mvc.perform(builder.header("Authorization",bearer(token)).contentType(MediaType.APPLICATION_JSON).content(payload));
    }
    private JsonNode body(MvcResult result) throws Exception { return json.readTree(result.getResponse().getContentAsString()); }
    private String path(String suffix) { return "/api/v1/workspaces/"+workspace.getId()+"/configuration"+suffix; }
    private String bearer(String token) { return "Bearer "+token; }
    private UUID subject(String token) throws Exception { return UUID.fromString(json.readTree(Base64.getUrlDecoder().decode(token.split("\\.")[1])).path("sub").asText()); }
    private String token(Role role,Workspace workspace,boolean ready) throws Exception {
        var account=new Account("cfg-"+UUID.randomUUID(),HASH,role,workspace==null?null:workspace.getId(),workspace==null?null:workspace.getWorkspaceKey());
        if (ready) account.changePassword(HASH);
        accounts.saveAndFlush(account);
        var login=new LoginRequest(account.getLoginName(),PASSWORD,role.isPlatformRole()?LoginRequest.Portal.PLATFORM:LoginRequest.Portal.ENTERPRISE,
                workspace==null?null:workspace.getWorkspaceKey());
        return body(mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(login)))
                .andExpect(status().isOk()).andReturn()).path("accessToken").asText();
    }
}
