package com.signmate.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.signmate.api.ApiException;
import java.text.Normalizer;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.OffsetDateTime;
import java.util.*;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.multipart.MultipartFile;

@Service
@Transactional
public class AiPracticeExamService {
    private static final int SIZE = 3;
    private static final List<String> SAMPLE_LABELS = List.of("Bế mạc", "Chào", "Cảm ơn");
    private static final Map<String, String> SITUATIONS = Map.of(
        "Bế mạc", "Bạn thông báo buổi sinh hoạt đã kết thúc.",
        "Cảm ơn", "Bạn vừa được một người bạn giúp đỡ.",
        "Xin lỗi", "Bạn vô tình làm gián đoạn việc của một người bạn.",
        "Chào", "Bạn gặp một người bạn trước giờ học.",
        "Bạn thân", "Bạn đang giới thiệu một người bạn rất thân.",
        "Học sinh", "Bạn đang giới thiệu người vừa đến lớp."
    );

    private final UserService users;
    private final StoreService store;
    private final HandSignGrader grader;
    private final JdbcTemplate jdbc;
    private final ObjectMapper json;
    private final RestClient ollama;
    private final String model;
    private final String apiKey;

    public AiPracticeExamService(UserService users, StoreService store, HandSignGrader grader, JdbcTemplate jdbc,
        ObjectMapper json, @Value("${OLLAMA_HOST:https://ollama.com}") String host,
        @Value("${OLLAMA_MODEL:gpt-oss:120b}") String model, @Value("${OLLAMA_API_KEY:}") String apiKey) {
        this.users = users;
        this.store = store;
        this.grader = grader;
        this.jdbc = jdbc;
        this.json = json;
        this.model = model;
        this.apiKey = apiKey;
        ollama = RestClient.builder().baseUrl(host)
            .requestFactory(AiServiceHttp.requestFactory(Duration.ofSeconds(2), Duration.ofSeconds(5))).build();
    }

    public record Question(UUID id, int position, String label, String situation, JsonNode result, boolean skipped, int rewardPoints) {}
    public record Exam(UUID id, String goal, int currentQuestion, List<Question> questions, ExamStats stats) {}
    public record ExamStats(Double averageScore, int attemptsUsed, Integer rewardPoints) {}
    public record Grade(JsonNode result, StoreService.Store store, Exam exam, Integer rewardPoints) {}
    private record ExamRow(UUID id, String goal, int position) {}
    private record Candidate(String label, String lesson, boolean learned) {}
    private record Draft(String label, String situation) {}
    private record Receipt(JsonNode result, Integer reward) {}

    public record Recent(UUID questionId, String label, double score, OffsetDateTime scoredAt) {}
    public record Overview(int learned, long needsReview, List<Recent> recent, int streakDays, Double averageScore) {}

    public Overview overview() {
        UUID user = users.current().id;
        var supported = new HashSet<String>();
        grader.labels().stream().map(this::key).forEach(supported::add);
        int learned = (int) jdbc.queryForList("""
            select distinct q.title from questions q join lessons l on l.id=q.lesson_id
             join lesson_progress p on p.lesson_id=l.id and p.user_id=?
             where l.published=true and (p.completed or p.theory_completed_at is not null)
            """, String.class, user).stream().map(this::key).filter(supported::contains).distinct().count();
        var latestScores = new LinkedHashMap<String, Double>();
        jdbc.query("""
            select q.label, q.score from ai_practice_questions q join ai_practice_exams e on e.id=q.exam_id
             where e.user_id=? and q.score is not null order by e.created_at desc, q.position desc
            """, rs -> { latestScores.putIfAbsent(rs.getString(1), rs.getDouble(2)); }, user);
        var recent = jdbc.query("""
            select id, label, score, scored_at from (
                select q.id, q.label, r.score, r.scored_at, r.scored_at as sort_at, q.position
                from ai_practice_receipts r join ai_practice_questions q on q.id=r.question_id
                join ai_practice_exams e on e.id=q.exam_id
                where e.user_id=? and r.score is not null
                union all
                select q.id, q.label, q.score, null, e.created_at, q.position
                from ai_practice_questions q join ai_practice_exams e on e.id=q.exam_id
                where e.user_id=? and q.score is not null and not exists (
                    select 1 from ai_practice_receipts r where r.question_id=q.id and r.score is not null
                )
            ) history order by sort_at desc, position desc limit 3
            """, (rs, n) -> new Recent(rs.getObject("id", UUID.class), rs.getString("label"),
                rs.getDouble("score"), rs.getObject("scored_at", OffsetDateTime.class)), user, user);
        var average = jdbc.queryForObject("""
            select avg(q.score) from ai_practice_questions q join ai_practice_exams e on e.id=q.exam_id
            where e.user_id=? and q.score is not null
            """, Double.class, user);
        var practiceDays = jdbc.query("""
            select distinct cast(r.scored_at at time zone 'Asia/Ho_Chi_Minh' as date) as practice_day
            from ai_practice_receipts r join ai_practice_questions q on q.id=r.question_id
            join ai_practice_exams e on e.id=q.exam_id
            where e.user_id=? and r.scored_at is not null order by practice_day desc
            """, (rs, n) -> rs.getObject(1, LocalDate.class), user);
        return new Overview(learned, latestScores.values().stream().filter(score -> score < 70).count(),
            recent, currentStreak(practiceDays), average);
    }

    private int currentStreak(List<LocalDate> days) {
        LocalDate expected = LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
        if (!days.isEmpty() && days.get(0).equals(expected.minusDays(1))) {
            expected = expected.minusDays(1);
        }
        int count = 0;
        for (LocalDate day : days) {
            if (!day.equals(expected)) break;
            count++;
            expected = expected.minusDays(1);
        }
        return count;
    }

    public Exam latest() {
        return latest(users.current().id);
    }

    public Exam create(String goal, UUID retryQuestion) {
        boolean singleRetry = "retry".equals(goal) && retryQuestion != null;
        boolean sample = "sample".equals(goal) && retryQuestion == null;
        if (!"review".equals(goal) && !"challenge".equals(goal) && !sample && !singleRetry) {
            throw ApiException.badRequest("Mục tiêu luyện tập không hợp lệ.");
        }
        var user = users.current();
        Exam active = latest(user.id);
        if (active != null && active.currentQuestion < active.questions.size()) {
            return active;
        }
        Draft retry = retryQuestion == null ? null : jdbc.query("""
            select q.label, q.situation from ai_practice_questions q join ai_practice_exams e on e.id=q.exam_id
            where e.user_id=? and q.id=? and (q.score is not null or (? and q.skipped))
            """, (rs, n) -> new Draft(rs.getString(1), rs.getString(2)), user.id, retryQuestion, singleRetry).stream().findFirst()
            .orElseThrow(this::invalidQuestion);
        List<Draft> draft;
        if (sample) {
            draft = sampleDraft();
        } else {
            String retryLabel = retry == null ? null : retry.label;
            var previousLabels = active == null ? Set.<String>of() : active.questions.stream()
                .map(Question::label).collect(java.util.stream.Collectors.toSet());
            var candidates = candidates(user.id, goal, retryLabel, previousLabels);
            if (retryLabel != null && (candidates.isEmpty() || !candidates.get(0).label.equals(retryLabel))) {
                throw ApiException.badRequest("Ký hiệu này hiện chưa thể luyện lại. Hãy tạo đề luyện mới.");
            }
            if (!singleRetry && candidates.size() < SIZE) {
                throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI_EXAM_CATALOG_UNAVAILABLE",
                    "Chưa có đủ ký hiệu trong danh mục luyện. Vui lòng thử lại sau.");
            }
            draft = singleRetry ? List.of(retry) : createDraft(candidates, goal, retryLabel);
        }
        users.currentForUpdate();
        active = latest(user.id);
        if (active != null && active.currentQuestion < active.questions.size()) {
            return active;
        }
        UUID id = UUID.randomUUID();
        jdbc.update("insert into ai_practice_exams (id, user_id, goal) values (?,?,?)", id, user.id, goal);
        for (int i = 0; i < draft.size(); i++) {
            var question = draft.get(i);
            jdbc.update("insert into ai_practice_questions (id,exam_id,position,label,situation) values (?,?,?,?,?)",
                UUID.randomUUID(), id, i, question.label, question.situation);
        }
        return examFor(user.id, id);
    }

    private List<Draft> sampleDraft() {
        if (!new HashSet<>(grader.labels()).containsAll(SAMPLE_LABELS)) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "AI_EXAM_CATALOG_UNAVAILABLE",
                "Bộ đề mẫu chưa có đủ ký hiệu trong HandSign. Vui lòng thử lại sau.");
        }
        return SAMPLE_LABELS.stream().map(label -> new Draft(label, SITUATIONS.get(label))).toList();
    }

    public Grade grade(UUID id, UUID questionId, UUID requestId, MultipartFile video) {
        UUID user = users.currentForUpdate().id;
        var exam = examFor(user, id);
        var question = exam.questions.stream().filter(item -> item.id.equals(questionId)).findFirst()
            .orElseThrow(this::invalidQuestion);
        var previous = jdbc.query(
            "select result_json, reward_points from ai_practice_receipts where question_id=? and request_id=?",
            (rs, row) -> new Receipt(parse(rs.getString(1)), rs.getObject(2, Integer.class)), questionId, requestId);
        if (!previous.isEmpty()) {
            return new Grade(previous.get(0).result, store.state(), exam, previous.get(0).reward);
        }
        if (exam.currentQuestion != question.position) {
            throw invalidQuestion();
        }

        store.requireAttempt();
        var result = grader.evaluate(question.label, video);
        var receipt = serialize(result);
        StoreService.Store wallet;
        int rewardPoints = 0;
        Double score = HandSignGrader.scored(result) ? result.path("form").path("score").asDouble() : null;
        if (score != null) {
            int previousPoints = store.state().wallet().pointsEarned();
            wallet = store.recordGradedAttempt();
            rewardPoints = wallet.wallet().pointsEarned() - previousPoints;
            jdbc.update("update ai_practice_questions set result_json=?, score=? where id=?",
                receipt, score, questionId);
        } else {
            wallet = store.state();
        }
        jdbc.update("""
            insert into ai_practice_receipts (question_id,request_id,result_json,reward_points,score,scored_at)
            values (?,?,?,?,?,?)
            """, questionId, requestId, receipt, rewardPoints, score, score == null ? null : OffsetDateTime.now());
        return new Grade(result, wallet, examFor(user, id), rewardPoints);
    }

    public Exam abandon(UUID id) {
        UUID user = users.currentForUpdate().id;
        var exam = examFor(user, id);
        if (exam.currentQuestion >= exam.questions.size()) return exam;
        jdbc.update("update ai_practice_questions set skipped=true where exam_id=? and position>=? and result_json is null",
            id, exam.currentQuestion);
        jdbc.update("update ai_practice_exams set current_question=? where id=?", exam.questions.size(), id);
        return examFor(user, id);
    }

    public Exam advance(UUID id, UUID questionId, boolean skip) {
        UUID user = users.currentForUpdate().id;
        var exam = examFor(user, id);
        var question = exam.questions.stream().filter(item -> item.id.equals(questionId)).findFirst()
            .orElseThrow(this::invalidQuestion);
        if (question.position < exam.currentQuestion) {
            return exam;
        }
        if (exam.currentQuestion != question.position || (question.result == null && !skip)) {
            throw invalidQuestion();
        }
        if (skip && question.result == null) {
            jdbc.update("update ai_practice_questions set skipped=true where id=?", questionId);
        }
        jdbc.update("update ai_practice_exams set current_question=? where id=?", question.position + 1, id);
        return examFor(user, id);
    }

    private List<Candidate> candidates(UUID user, String goal, String retryLabel,
        Set<String> previousLabels) {
        var vocabulary = new LinkedHashMap<String, String>();
        for (String label : grader.labels()) {
            vocabulary.putIfAbsent(key(label), label);
        }
        var course = jdbc.query("""
            select q.title, l.title as lesson, l.chapter_id, case when p.completed or p.theory_completed_at is not null
                then true else false end as learned
              from questions q join lessons l on l.id=q.lesson_id
              left join lesson_progress p on p.lesson_id=l.id and p.user_id=?
             where l.published=true
             order by l.chapter_id, l.position, q.position, q.id
            """, (rs, n) -> new Candidate(vocabulary.get(key(rs.getString("title"))), rs.getString("lesson"),
                rs.getBoolean("learned")), user);
        var scores = new HashMap<String, Double>();
        jdbc.query("""
            select q.label, q.score from ai_practice_questions q join ai_practice_exams e on e.id=q.exam_id
             where e.user_id=? and q.score is not null order by e.created_at desc
            """, rs -> { scores.putIfAbsent(rs.getString(1), rs.getDouble(2)); }, user);
        var unique = new LinkedHashMap<String, Candidate>();
        course.stream().filter(c -> c.label != null).forEach(c -> unique.putIfAbsent(c.label, c));
        for (String label : vocabulary.values()) {
            unique.putIfAbsent(label, new Candidate(label, null, false));
        }
        var selected = new ArrayList<Candidate>();
        if (retryLabel != null && unique.containsKey(retryLabel)) {
            selected.add(unique.remove(retryLabel));
        }
        var pool = new ArrayList<>(unique.values());
        var fresh = pool.stream().filter(c -> !previousLabels.contains(c.label)).toList();
        if (fresh.size() >= SIZE - selected.size()) {
            pool = new ArrayList<>(fresh);
        }
        while (selected.size() < 9 && !pool.isEmpty()) {
            int total = pool.stream().mapToInt(c -> candidateWeight(c, goal, scores)).sum();
            int draw = ThreadLocalRandom.current().nextInt(total);
            for (int index = 0; index < pool.size(); index++) {
                var candidate = pool.get(index);
                draw -= candidateWeight(candidate, goal, scores);
                if (draw < 0) {
                    selected.add(pool.remove(index));
                    break;
                }
            }
        }
        return selected;
    }

    private int candidateWeight(Candidate candidate, String goal, Map<String, Double> scores) {
        if ("review".equals(goal)) {
            return 1 + (candidate.learned ? 4 : 0)
                + (scores.getOrDefault(candidate.label, 100.0) < 70 ? 3 : 0);
        }
        return 1;
    }

    private List<Draft> createDraft(List<Candidate> candidates, String goal, String retryLabel) {
        if (!apiKey.isBlank()) {
            try {
                var allowed = candidates.stream().map(Candidate::label).toList();
                var response = ollama.post().uri("/api/chat").headers(headers -> headers.setBearerAuth(apiKey))
                    .body(Map.of("model", model, "stream", false, "format", "json", "messages", List.of(
                        Map.of("role", "system", "content", "Tạo đúng 3 câu luyện VSL khác nhau. Chọn ưu tiên theo thứ tự danh sách. Mỗi tình huống tiếng Việt dài tối đa 160 ký tự. Trả JSON { \"questions\": [{\"label\": \"một ký hiệu đúng y hệt danh sách\", \"situation\": \"tình huống\"}] }."),
                        Map.of("role", "user", "content", "Mục tiêu: " + goal + ". Danh sách ưu tiên: " + serialize(allowed)
                            + (retryLabel == null ? "" : ". Câu đầu bắt buộc là: " + retryLabel))
                    ))).retrieve().body(JsonNode.class);
                if (response != null) {
                    var output = json.readTree(response.path("message").path("content").asText()).path("questions");
                    var selected = new LinkedHashMap<String, Draft>();
                    for (JsonNode item : output) {
                        String label = item.path("label").asText();
                        String situation = item.path("situation").asText().trim();
                        if (allowed.contains(label) && !situation.isBlank() && situation.length() <= 240) {
                            selected.putIfAbsent(label, new Draft(label, situation));
                        }
                    }
                    if (output.isArray() && output.size() == SIZE && selected.size() == SIZE
                        && (retryLabel == null || selected.keySet().iterator().next().equals(retryLabel))) {
                        return List.copyOf(selected.values());
                    }
                }
            } catch (RestClientException | JsonProcessingException ignored) {
                // The local catalog is the fallback for provider failures.
            }
        }
        return candidates.stream().limit(SIZE).map(candidate -> new Draft(candidate.label,
            SITUATIONS.getOrDefault(candidate.label, candidate.lesson == null
                ? "Hãy thực hiện ký hiệu “" + candidate.label + "” trước camera."
                : "Bạn đang ôn nhóm ký hiệu trong bài “" + candidate.lesson + "”."))).toList();
    }

    private Exam latest(UUID user) {
        return jdbc.query("""
            select id, goal, current_question from ai_practice_exams
             where user_id=? order by created_at desc, id desc limit 1
            """, this::row, user).stream().findFirst().map(this::view).orElse(null);
    }

    private Exam examFor(UUID user, UUID id) {
        return jdbc.query("select id, goal, current_question from ai_practice_exams where user_id=? and id=?",
            this::row, user, id).stream().findFirst().map(this::view).orElseThrow(this::invalidQuestion);
    }

    private ExamRow row(java.sql.ResultSet rs, int index) throws java.sql.SQLException {
        return new ExamRow(rs.getObject("id", UUID.class), rs.getString("goal"), rs.getInt("current_question"));
    }

    private Exam view(ExamRow exam) {
        var questions = jdbc.query("""
            select q.id, q.position, q.label, q.situation, q.result_json, q.skipped,
                (select coalesce(sum(r.reward_points), 0) from ai_practice_receipts r
                  where r.question_id=q.id) as reward_points
            from ai_practice_questions q where q.exam_id=? order by q.position
            """, (rs, n) -> new Question(rs.getObject("id", UUID.class), rs.getInt("position"),
                rs.getString("label"), rs.getString("situation"), parse(rs.getString("result_json")), rs.getBoolean("skipped"),
                rs.getInt("reward_points")), exam.id);
        var average = questions.stream().filter(q -> q.result != null)
            .mapToDouble(q -> q.result.path("form").path("score").asDouble()).average();
        var receipts = jdbc.query("""
            select r.result_json, r.reward_points from ai_practice_receipts r
              join ai_practice_questions q on q.id=r.question_id where q.exam_id=?
            """, (rs, n) -> new Receipt(parse(rs.getString(1)), rs.getObject(2, Integer.class)), exam.id)
            .stream().filter(receipt -> HandSignGrader.scored(receipt.result)).toList();
        Integer reward = receipts.stream().anyMatch(receipt -> receipt.reward == null) ? null
            : receipts.stream().mapToInt(Receipt::reward).sum();
        return new Exam(exam.id, exam.goal, exam.position, questions,
            new ExamStats(average.isPresent() ? average.getAsDouble() : null, receipts.size(), reward));
    }

    private ApiException invalidQuestion() {
        return ApiException.conflict("AI_EXAM_QUESTION_CHANGED", "Câu luyện đã thay đổi. Vui lòng tải lại phiên.");
    }

    private String key(String value) {
        return Normalizer.normalize(value.strip(), Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
    }

    private JsonNode parse(String value) {
        try {
            return value == null ? null : json.readTree(value);
        } catch (JsonProcessingException invalid) {
            throw new IllegalStateException("Invalid stored AI result", invalid);
        }
    }

    private String serialize(Object value) {
        try {
            return json.writeValueAsString(value);
        } catch (JsonProcessingException invalid) {
            throw new IllegalStateException("Could not serialize AI exam data", invalid);
        }
    }
}
