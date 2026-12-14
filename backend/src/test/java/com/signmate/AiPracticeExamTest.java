package com.signmate;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.signmate.service.HandSignGrader;
import java.util.List;
import java.util.Map;
import java.util.HashSet;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

@SpringBootTest(properties = "OLLAMA_API_KEY=")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AiPracticeExamTest {
    private static final String PATH = "/api/v1/ai-practice";
    private static final String OWNER = "ai-exam-test";
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @MockitoBean HandSignGrader grader;

    @Test
    void sampleExamUsesThreeFixedModelSupportedSignsInOrder() throws Exception {
        when(grader.labels()).thenReturn(List.of("Cảm ơn", "Chào", "Bế mạc", "Đi"));
        var exam = send(post(PATH), Map.of("goal", "sample"));
        org.assertj.core.api.Assertions.assertThat(exam.path("goal").asText()).isEqualTo("sample");
        org.assertj.core.api.Assertions.assertThat(exam.path("questions")).hasSize(3);
        var labels = new java.util.ArrayList<String>();
        for (var question : exam.path("questions")) {
            labels.add(question.path("label").asText());
            org.assertj.core.api.Assertions.assertThat(question.path("situation").asText()).isNotBlank();
        }
        org.assertj.core.api.Assertions.assertThat(labels).containsExactly("Bế mạc", "Chào", "Cảm ơn");
    }

    @Test
    void sampleExamRejectsUnavailableLabelInsteadOfCreatingAnUnscorableQuestion() throws Exception {
        when(grader.labels()).thenReturn(List.of("Bế mạc", "Cảm ơn", "Đi"));
        mvc.perform(post(PATH).with(jwt().jwt(j -> j.subject(OWNER)))
            .contentType("application/json").content(json.writeValueAsBytes(Map.of("goal", "sample"))))
            .andExpect(status().isServiceUnavailable());
    }

    @Test
    void abandoningAnExamKeepsGradedResultsAndAllowsAnotherWithoutCharging() throws Exception {
        when(grader.labels()).thenReturn(List.of("Bế mạc", "Chào", "Cảm ơn"));
        var exam = send(post(PATH), Map.of("goal", "sample"));
        String id = exam.path("id").asText();
        String firstQuestion = exam.path("questions").get(0).path("id").asText();
        when(grader.evaluate(eq("Bế mạc"), any())).thenReturn(
            json.readTree("{\"status\":\"correct\",\"form\":{\"score\":80}}"));
        submit(id, firstQuestion, UUID.randomUUID()).andExpect(status().isOk());
        int remaining = send(get("/api/v1/store"), null).path("wallet").path("free").asInt();

        String abandonPath = PATH + "/" + id + "/abandon";
        mvc.perform(post(abandonPath)).andExpect(status().isUnauthorized());
        mvc.perform(post(abandonPath).with(jwt().jwt(j -> j.subject("other-ai-exam-user"))))
            .andExpect(status().isConflict());
        var abandoned = send(post(abandonPath), null);

        org.assertj.core.api.Assertions.assertThat(abandoned.path("currentQuestion").asInt()).isEqualTo(3);
        org.assertj.core.api.Assertions.assertThat(abandoned.path("questions").get(0).path("result").path("form").path("score").asInt()).isEqualTo(80);
        org.assertj.core.api.Assertions.assertThat(abandoned.path("questions").get(0).path("skipped").asBoolean()).isFalse();
        org.assertj.core.api.Assertions.assertThat(abandoned.path("questions").get(1).path("skipped").asBoolean()).isTrue();
        org.assertj.core.api.Assertions.assertThat(abandoned.path("questions").get(2).path("skipped").asBoolean()).isTrue();
        org.assertj.core.api.Assertions.assertThat(abandoned.path("stats").path("attemptsUsed").asInt()).isEqualTo(1);
        org.assertj.core.api.Assertions.assertThat(send(get("/api/v1/store"), null).path("wallet").path("free").asInt()).isEqualTo(remaining);

        var replacement = send(post(PATH), Map.of("goal", "sample"));
        org.assertj.core.api.Assertions.assertThat(replacement.path("id").asText()).isNotEqualTo(id);
    }

    @Test
    void aNewExamAvoidsThePreviousThreeLabelsWhenEnoughSignsRemain() throws Exception {
        var supported = List.of("Bệnh nhân", "Cá", "Học sinh", "Lây bệnh", "Rau",
            "Rẽ phải", "Trường học", "Xe đạp", "Xin lỗi", "Đi");
        when(grader.labels()).thenReturn(supported);
        var first = send(post(PATH), Map.of("goal", "challenge"));
        var firstLabels = new HashSet<String>();
        var firstQuestions = first.path("questions");
        org.assertj.core.api.Assertions.assertThat(firstQuestions).hasSize(3);
        for (var question : firstQuestions) {
            firstLabels.add(question.path("label").asText());
            send(post(PATH + "/" + first.path("id").asText() + "/advance"),
                Map.of("questionId", question.path("id").asText(), "skip", true));
        }

        var second = send(post(PATH), Map.of("goal", "challenge"));
        org.assertj.core.api.Assertions.assertThat(second.path("questions")).hasSize(3);
        for (var question : second.path("questions")) {
            org.assertj.core.api.Assertions.assertThat(supported).contains(question.path("label").asText());
            org.assertj.core.api.Assertions.assertThat(firstLabels).doesNotContain(question.path("label").asText());
        }
    }

    @Test
    void anExamCanUseSignsSupportedByTheModelButAbsentFromPublishedLessons() throws Exception {
        var supported = List.of("An ủi", "Ban ngày", "Băn khoăn");
        when(grader.labels()).thenReturn(supported);
        var exam = send(post(PATH), Map.of("goal", "challenge"));
        var questions = exam.path("questions");
        org.assertj.core.api.Assertions.assertThat(questions).hasSize(3);
        var labels = new HashSet<String>();
        for (var question : questions) {
            labels.add(question.path("label").asText());
            org.assertj.core.api.Assertions.assertThat(question.path("situation").asText())
                .contains(question.path("label").asText()).doesNotContain("null");
        }
        org.assertj.core.api.Assertions.assertThat(labels).containsExactlyInAnyOrderElementsOf(supported);
    }

    @Test
    void reloadsExamAndChargesAValidClipExactlyOnce() throws Exception {
        when(grader.labels()).thenReturn(List.of("Đi", "Học sinh", "Xin lỗi"));
        var exam = send(post(PATH), Map.of("goal", "review"));
        String id = exam.path("id").asText();
        var questions = exam.path("questions");
        org.assertj.core.api.Assertions.assertThat(questions).hasSize(3)
            .allMatch(q -> List.of("Đi", "Học sinh", "Xin lỗi").contains(q.path("label").asText()));
        String question = questions.get(0).path("id").asText();
        String label = questions.get(0).path("label").asText();

        when(grader.evaluate(eq(label), any())).thenReturn(
            json.readTree("{\"status\":\"not_scored\",\"form\":{\"score\":null}}"),
            json.readTree("{\"status\":\"correct\",\"form\":{\"score\":85}}")
        );
        submit(id, question, UUID.randomUUID()).andExpect(status().isOk())
            .andExpect(jsonPath("$.store.wallet.free").value(5));
        String next = PATH + "/" + id + "/advance";
        mvc.perform(post(next).with(jwt().jwt(j -> j.subject(OWNER))).contentType("application/json")
            .content(json.writeValueAsBytes(Map.of("questionId", question)))).andExpect(status().isConflict());

        UUID receipt = UUID.randomUUID();
        submit(id, question, receipt).andExpect(status().isOk()).andExpect(jsonPath("$.store.wallet.free").value(4));
        submit(id, question, receipt).andExpect(status().isOk()).andExpect(jsonPath("$.store.wallet.free").value(4));
        verify(grader, times(2)).evaluate(eq(label), any());
        var stats = send(get(PATH), null).path("stats");
        org.assertj.core.api.Assertions.assertThat(stats.path("averageScore").asDouble()).isEqualTo(85);
        org.assertj.core.api.Assertions.assertThat(stats.path("attemptsUsed").asInt()).isEqualTo(1);
        org.assertj.core.api.Assertions.assertThat(stats.path("rewardPoints").asInt()).isEqualTo(30);
        var loaded = send(get(PATH), null);
        org.assertj.core.api.Assertions.assertThat(loaded.path("questions").get(0).path("rewardPoints").asInt()).isEqualTo(30);
        org.assertj.core.api.Assertions.assertThat(loaded.path("questions").get(0).path("result").path("status").asText())
            .isEqualTo("correct");

        send(post(next), Map.of("questionId", question));
        org.assertj.core.api.Assertions.assertThat(send(get(PATH), null).path("currentQuestion").asInt()).isEqualTo(1);
        String secondQuestion = questions.get(1).path("id").asText();
        send(post(next), Map.of("questionId", secondQuestion, "skip", true));
        var resumed = send(get(PATH), null);
        org.assertj.core.api.Assertions.assertThat(resumed.path("currentQuestion").asInt()).isEqualTo(2);
        org.assertj.core.api.Assertions.assertThat(resumed.path("questions").get(1).path("skipped").asBoolean()).isTrue();
        org.assertj.core.api.Assertions.assertThat(resumed.path("questions").get(1).path("result").isNull()).isTrue();
        mvc.perform(post(next).with(jwt().jwt(j -> j.subject("different-ai-exam-user")))
            .contentType("application/json").content(json.writeValueAsBytes(Map.of("questionId", question))))
            .andExpect(status().isConflict());

        var overview = send(get(PATH + "/overview"), null);
        org.assertj.core.api.Assertions.assertThat(overview.path("streakDays").asInt()).isEqualTo(1);
        org.assertj.core.api.Assertions.assertThat(overview.path("averageScore").asDouble()).isEqualTo(85);
        var recent = overview.path("recent");
        org.assertj.core.api.Assertions.assertThat(recent).hasSize(1);
        org.assertj.core.api.Assertions.assertThat(recent.get(0).path("score").asDouble()).isEqualTo(85);
        org.assertj.core.api.Assertions.assertThat(recent.get(0).path("scoredAt").asText()).isNotBlank();

        send(post(next), Map.of("questionId", questions.get(2).path("id").asText(), "skip", true));
        var retry = send(post(PATH), Map.of("goal", "review", "retryQuestion", question));
        org.assertj.core.api.Assertions.assertThat(retry.path("id").asText()).isNotEqualTo(id);
        org.assertj.core.api.Assertions.assertThat(retry.path("questions").get(0).path("label").asText()).isEqualTo(label);

        String retryPath = PATH + "/" + retry.path("id").asText() + "/advance";
        for (var item : retry.path("questions")) {
            send(post(retryPath), Map.of("questionId", item.path("id").asText(), "skip", true));
        }
        var singleRetry = send(post(PATH), Map.of("goal", "retry", "retryQuestion", secondQuestion));
        org.assertj.core.api.Assertions.assertThat(singleRetry.path("questions")).hasSize(1);
        org.assertj.core.api.Assertions.assertThat(singleRetry.path("questions").get(0).path("label").asText())
            .isEqualTo(questions.get(1).path("label").asText());
        var finished = send(post(PATH + "/" + singleRetry.path("id").asText() + "/advance"),
            Map.of("questionId", singleRetry.path("questions").get(0).path("id").asText(), "skip", true));
        org.assertj.core.api.Assertions.assertThat(finished.path("currentQuestion").asInt()).isEqualTo(1);

    }

    @Test
    void grantsFiveFreeGradedAttemptsAndRejectsTheSixth() throws Exception {
        when(grader.labels()).thenReturn(List.of("Đi", "Học sinh", "Xin lỗi"));
        var exam = send(post(PATH), Map.of("goal", "review"));
        String id = exam.path("id").asText();
        String question = exam.path("questions").get(0).path("id").asText();
        when(grader.evaluate(anyString(), any())).thenReturn(
            json.readTree("{\"status\":\"correct\",\"form\":{\"score\":85}}"));
        org.assertj.core.api.Assertions.assertThat(send(get("/api/v1/store"), null).path("wallet").path("free").asInt()).isEqualTo(5);
        for (int used = 1; used <= 5; used++) {
            submit(id, question, UUID.randomUUID()).andExpect(status().isOk())
                .andExpect(jsonPath("$.store.wallet.free").value(5 - used));
        }
        submit(id, question, UUID.randomUUID()).andExpect(status().isConflict());
        verify(grader, times(5)).evaluate(anyString(), any());
    }

    private JsonNode send(MockHttpServletRequestBuilder request, Object body) throws Exception {
        if (body != null) request.contentType("application/json").content(json.writeValueAsBytes(body));
        return json.readTree(mvc.perform(request.with(jwt().jwt(j -> j.subject(OWNER))))
            .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
    }

    private org.springframework.test.web.servlet.ResultActions submit(String exam, String question, UUID request) throws Exception {
        return mvc.perform(multipart("/api/v1/store/practice")
            .file(new MockMultipartFile("video", "sample.webm", "video/webm", new byte[]{1, 2, 3}))
            .param("examId", exam).param("questionId", question).param("requestId", request.toString())
            .with(jwt().jwt(j -> j.subject(OWNER))));
    }
}
