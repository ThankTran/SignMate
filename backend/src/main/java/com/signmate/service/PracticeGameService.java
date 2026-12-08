package com.signmate.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.signmate.api.ApiException;
import com.signmate.domain.AppUser;
import com.signmate.domain.GamePracticeAnswer;
import com.signmate.domain.GamePracticeSession;
import com.signmate.domain.GamePracticeSession.Game;
import com.signmate.domain.GamePracticeSession.Status;
import com.signmate.service.PracticeGameCatalog.*;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class PracticeGameService {
    public record MediaItem(UUID id, String videoUrl) {}
    public record Option(UUID id, String term, String videoUrl) {}
    public record Match(UUID questionId, UUID optionId) {}
    public record RoundView(int number, String prompt, List<MediaItem> items, List<Option> options,
                            List<Match> matches) {}
    public record Summary(UUID id, Game game, Status status, int totalRounds, int completedRounds,
                          int firstTryCorrect, int firstTryWrong, int wrongAttempts, double accuracy,
                          Instant startedAt, Instant finishedAt, long durationSeconds) {}
    public record SessionView(Summary summary, RoundView round) {}
    public record Feedback(boolean correct, UUID questionId, UUID optionId, UUID correctOptionId,
                           String term, String explanation, List<Option> revealedOptions) {}
    public record AnswerView(SessionView session, Feedback feedback) {}
    public record Review(UUID questionId, String prompt, String term, String videoUrl,
                         List<String> selectedTerms, String explanation) {}
    public record Result(Summary summary, List<Review> review) {}

    private final OrmStore db;
    private final UserService users;
    private final PracticeGameCatalog catalog;
    private final ObjectMapper json;

    public PracticeGameService(OrmStore db, UserService users, PracticeGameCatalog catalog,
                               ObjectMapper json) {
        this.db = db;
        this.users = users;
        this.catalog = catalog;
        this.json = json;
    }

    public List<GameOptions> games() {
        return catalog.games();
    }

    public SessionView start(UUID requestId, Game game, int total) {
        AppUser owner = users.currentForUpdate();
        var existing = db.one(GamePracticeSession.class,
            "select s from GamePracticeSession s where s.id=:id and s.user=:owner",
            Map.of("id", requestId, "owner", owner));
        if (existing.isPresent()) {
            var session = existing.get();
            if (session.game != game || session.totalRounds != total) {
                throw ApiException.conflict("Yêu cầu bắt đầu đã được sử dụng.");
            }
            return view(session, plan(session));
        }

        Plan plan = catalog.create(game, total);
        var session = new GamePracticeSession();
        session.id = requestId;
        session.user = owner;
        session.game = game;
        session.totalRounds = total;
        session.startedAt = Instant.now();
        try {
            session.planJson = json.writeValueAsString(plan);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("Unable to store practice questions", error);
        }
        db.save(session);
        return view(session, plan);
    }

    public SessionView session(UUID id) {
        var session = owned(id, false);
        return view(session, plan(session));
    }

    public AnswerView answer(UUID id, UUID requestId, UUID questionId, UUID optionId) {
        var session = owned(id, true);
        Plan plan = plan(session);
        var retry = db.one(GamePracticeAnswer.class,
            "select a from GamePracticeAnswer a where a.session=:s and a.requestId=:r",
            Map.of("s", session, "r", requestId));
        if (retry.isPresent()) {
            var submitted = retry.get();
            if (!submitted.questionId.equals(questionId) || !submitted.optionId.equals(optionId)) {
                throw ApiException.conflict("Yêu cầu trả lời đã được sử dụng.");
            }
            Round round = plan.rounds().stream()
                .filter(candidate -> candidate.items().stream().anyMatch(item -> item.id().equals(questionId)))
                .findFirst().orElseThrow();
            return answerView(session, plan, round, submitted);
        }

        requireInProgress(session);
        int activeIndex = roundIndex(session);
        if (activeIndex >= plan.rounds().size()) {
            throw ApiException.conflict("Tất cả lượt chơi đã được trả lời.");
        }
        Round round = plan.rounds().get(activeIndex);
        Item item = round.items().stream().filter(candidate -> candidate.id().equals(questionId))
            .findFirst().orElseThrow(() -> ApiException.conflict("Lượt chơi này không còn khả dụng."));
        if (round.choices().stream().noneMatch(choice -> choice.id().equals(optionId))) {
            throw ApiException.badRequest("Đáp án không thuộc lượt chơi này.");
        }

        List<GamePracticeAnswer> previous = session.game == Game.MATCHING
            ? matchingAnswers(session, round)
            : List.of();
        if (previous.stream().anyMatch(answer -> answer.questionId.equals(questionId) || answer.optionId.equals(optionId))) {
            throw ApiException.conflict("Cặp ký hiệu này đã được ghép.");
        }

        long attemptCount = db.count(
            "select count(a) from GamePracticeAnswer a where a.session=:s and a.questionId=:q",
            Map.of("s", session, "q", questionId));
        var submitted = new GamePracticeAnswer();
        submitted.session = session;
        submitted.requestId = requestId;
        submitted.questionId = questionId;
        submitted.optionId = optionId;
        submitted.attemptNumber = Math.toIntExact(attemptCount + 1);
        submitted.correct = item.correctId().equals(optionId);
        db.save(submitted);

        if (!submitted.correct) {
            session.wrongAttempts++;
        } else if (attemptCount == 0) {
            session.firstTryCorrect++;
        }
        if (submitted.correct || session.game != Game.MATCHING) {
            session.completedRounds++;
        }
        return answerView(session, plan, round, submitted);
    }

    public Result complete(UUID id) {
        var session = owned(id, true);
        if (session.status != Status.COMPLETED) {
            requireInProgress(session);
            if (session.completedRounds != session.totalRounds) {
                throw ApiException.conflict("Hãy hoàn thành tất cả lượt trước khi xem kết quả.");
            }
            session.status = Status.COMPLETED;
            session.finishedAt = Instant.now();
        }
        return result(session);
    }

    public void abandon(UUID id) {
        var session = owned(id, true);
        if (session.status == Status.ABANDONED) {
            return;
        }
        requireInProgress(session);
        session.status = Status.ABANDONED;
        session.finishedAt = Instant.now();
    }

    public Result result(UUID id) {
        var session = owned(id, false);
        if (session.status != Status.COMPLETED) {
            throw ApiException.conflict("Phiên luyện tập chưa hoàn thành.");
        }
        return result(session);
    }

    public List<Summary> history(Game game) {
        AppUser owner = users.current();
        String query = "select s from GamePracticeSession s where s.user=:owner and s.status=:status";
        Map<String, Object> params = new HashMap<>(Map.of("owner", owner, "status", Status.COMPLETED));
        if (game != null) {
            query += " and s.game=:game";
            params.put("game", game);
        }
        return db.list(GamePracticeSession.class, query + " order by s.finishedAt desc, s.id desc",
            params, 100).stream().map(this::summary).toList();
    }

    private GamePracticeSession owned(UUID id, boolean lock) {
        AppUser owner = users.current();
        var session = lock ? db.lock(GamePracticeSession.class, id) : db.get(GamePracticeSession.class, id);
        AppUser sessionOwner = (AppUser) org.hibernate.Hibernate.unproxy(session.user);
        if (!sessionOwner.id.equals(owner.id)) {
            throw ApiException.missing("GamePracticeSession");
        }
        return session;
    }

    private static void requireInProgress(GamePracticeSession session) {
        if (session.status != Status.IN_PROGRESS) {
            throw ApiException.conflict("Phiên luyện tập đã kết thúc.");
        }
    }

    private Plan plan(GamePracticeSession session) {
        try {
            return json.readValue(session.planJson, Plan.class);
        } catch (JsonProcessingException error) {
            throw new IllegalStateException("Unable to restore practice questions", error);
        }
    }

    private static int roundIndex(GamePracticeSession session) {
        return session.game == Game.MATCHING
            ? session.completedRounds / PracticeGameCatalog.MATCH_SIZE
            : session.completedRounds;
    }

    private SessionView view(GamePracticeSession session, Plan plan) {
        int index = roundIndex(session);
        RoundView round = session.status == Status.IN_PROGRESS && index < plan.rounds().size()
            ? roundView(session, plan.rounds().get(index), index) : null;
        return new SessionView(summary(session), round);
    }

    private RoundView roundView(GamePracticeSession session, Round round, int index) {
        boolean matching = session.game == Game.MATCHING;
        boolean showPromptVideo = matching || session.game == Game.GUESS_MEANING;
        boolean showOptionVideo = session.game == Game.FIND_SIGN || session.game == Game.CONTEXT;
        var items = round.items().stream().map(item -> new MediaItem(item.id(),
            showPromptVideo ? item.sign().videoUrl() : null)).toList();
        var choices = round.choices().stream().map(choice -> new Option(choice.id(),
            showOptionVideo ? null : choice.sign().term(),
            showOptionVideo ? choice.sign().videoUrl() : null)).toList();
        var matches = matching
            ? matchingAnswers(session, round).stream().map(answer -> new Match(answer.questionId, answer.optionId)).toList()
            : List.<Match>of();
        return new RoundView(index + 1, round.prompt(), items, choices, matches);
    }

    private List<GamePracticeAnswer> matchingAnswers(GamePracticeSession session, Round round) {
        return db.list(GamePracticeAnswer.class,
            "select a from GamePracticeAnswer a where a.session=:s and a.correct=true and a.questionId in :ids",
            Map.of("s", session, "ids", round.items().stream().map(Item::id).toList()),
            PracticeGameCatalog.MATCH_SIZE);
    }

    private AnswerView answerView(GamePracticeSession session, Plan plan, Round round, GamePracticeAnswer answer) {
        Item item = round.items().stream().filter(value -> value.id().equals(answer.questionId))
            .findFirst().orElseThrow();
        boolean reveal = session.game != Game.MATCHING;
        List<Option> options = reveal ? round.choices().stream()
            .map(choice -> new Option(choice.id(), choice.sign().term(), null)).toList() : List.of();
        var feedback = new Feedback(answer.correct, answer.questionId, answer.optionId,
            reveal || answer.correct ? item.correctId() : null,
            reveal || answer.correct ? item.sign().term() : null,
            reveal ? round.explanation() : null, options);
        return new AnswerView(view(session, plan), feedback);
    }

    private Summary summary(GamePracticeSession session) {
        int firstTryWrong = session.status == Status.COMPLETED
            ? session.totalRounds - session.firstTryCorrect : 0;
        double accuracy = session.completedRounds == 0 ? 0
            : Math.round(1000.0 * session.firstTryCorrect / session.completedRounds) / 10.0;
        Instant until = session.finishedAt == null ? Instant.now() : session.finishedAt;
        return new Summary(session.id, session.game, session.status, session.totalRounds,
            session.completedRounds, session.firstTryCorrect, firstTryWrong, session.wrongAttempts, accuracy,
            session.startedAt, session.finishedAt, Math.max(0, Duration.between(session.startedAt, until).getSeconds()));
    }

    private Result result(GamePracticeSession session) {
        List<GamePracticeAnswer> mistakes = db.list(GamePracticeAnswer.class,
            "select a from GamePracticeAnswer a where a.session=:s and a.correct=false order by a.attemptNumber",
            Map.of("s", session), Integer.MAX_VALUE);
        Map<UUID, List<UUID>> selections = new HashMap<>();
        for (GamePracticeAnswer answer : mistakes) {
            selections.computeIfAbsent(answer.questionId, ignored -> new ArrayList<>()).add(answer.optionId);
        }

        List<Review> review = new ArrayList<>();
        for (Round round : plan(session).rounds()) {
            Map<UUID, String> choices = new HashMap<>();
            round.choices().forEach(choice -> choices.put(choice.id(), choice.sign().term()));
            for (Item item : round.items()) {
                if (selections.containsKey(item.id())) {
                    var terms = selections.get(item.id()).stream().map(choices::get).distinct().toList();
                    review.add(new Review(item.id(), round.prompt(), item.sign().term(), item.sign().videoUrl(),
                        terms, round.explanation()));
                }
            }
        }
        return new Result(summary(session), review);
    }
}
