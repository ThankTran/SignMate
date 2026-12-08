package com.signmate.service;

import com.signmate.api.ApiException;
import com.signmate.domain.GamePracticeSession.Game;
import com.signmate.domain.PracticeContextPrompt;
import com.signmate.domain.Question;
import java.text.Normalizer;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

@Component
public class PracticeGameCatalog {
    private static final List<Integer> ROUND_COUNTS = List.of(5, 10, 15, 20);
    static final int MATCH_SIZE = 5;

    record Sign(long id, String term, String videoUrl) {}
    record Context(Sign sign, String prompt, String explanation) {}
    record Choice(UUID id, Sign sign) {}
    record Item(UUID id, Sign sign, UUID correctId) {}
    record Round(String prompt, String explanation, List<Item> items, List<Choice> choices) {}
    record Plan(List<Round> rounds) {}

    public record GameOptions(Game game, List<Integer> availableRounds) {}

    private final OrmStore db;

    public PracticeGameCatalog(OrmStore db) {
        this.db = db;
    }

    List<GameOptions> games() {
        List<Sign> signs = signs();
        int contexts = contexts(signs).size();
        return Arrays.stream(Game.values())
            .map(game -> new GameOptions(game, available(game, signs.size(), contexts)))
            .toList();
    }

    Plan create(Game game, int total) {
        if (!ROUND_COUNTS.contains(total)) {
            throw ApiException.badRequest("Chọn 5, 10, 15 hoặc 20 lượt.");
        }

        List<Sign> signs = shuffled(signs());
        List<Context> contexts = game == Game.CONTEXT ? shuffled(contexts(signs)) : List.of();
        List<Integer> allowed = available(game, signs.size(), contexts.size());
        if (!allowed.contains(total)) {
            throw new ApiException(
                HttpStatus.CONFLICT, "PRACTICE_INSUFFICIENT_CONTENT",
                "Chưa đủ dữ liệu cho số lượt đã chọn.", Map.of("availableRounds", allowed)
            );
        }

        List<Round> rounds = new ArrayList<>();
        if (game == Game.MATCHING) {
            for (int offset = 0; offset < total; offset += MATCH_SIZE) {
                List<Choice> choices = signs.subList(offset, offset + MATCH_SIZE).stream()
                    .map(PracticeGameCatalog::choice).toList();
                rounds.add(new Round("Ghép video với từ tương ứng.", "",
                    shuffled(choices.stream().map(PracticeGameCatalog::item).toList()),
                    shuffled(choices)));
            }
        } else {
            for (int index = 0; index < total; index++) {
                Context context = game == Game.CONTEXT ? contexts.get(index) : null;
                Sign sign = context == null ? signs.get(index) : context.sign();
                rounds.add(quiz(game, sign, context, signs));
            }
        }
        return new Plan(rounds);
    }

    private static Round quiz(Game game, Sign sign, Context context, List<Sign> signs) {
        Choice correct = choice(sign);
        List<Choice> options = new ArrayList<>(List.of(correct));
        shuffled(signs).stream()
            .filter(candidate -> candidate.id() != sign.id())
            .limit(3)
            .map(PracticeGameCatalog::choice)
            .forEach(options::add);
        String prompt = switch (game) {
            case CONTEXT -> context.prompt();
            case GUESS_MEANING -> "Ký hiệu trong video có nghĩa là gì?";
            case FIND_SIGN -> "Hãy chọn ký hiệu có nghĩa là “" + sign.term() + "”.";
            case MATCHING -> throw new IllegalArgumentException("Matching requires a group of signs");
        };
        String explanation = context == null ? "Ký hiệu có nghĩa là “" + sign.term() + "”." : context.explanation();
        return new Round(prompt, explanation, List.of(item(correct)), shuffled(options));
    }

    private List<Sign> signs() {
        List<Question> entries = db.list(Question.class,
            "select q from Question q join q.lesson l where l.published = true order by q.id",
            Map.of(), Integer.MAX_VALUE);
        Set<String> terms = new HashSet<>();
        Set<String> videos = new HashSet<>();
        List<Sign> signs = new ArrayList<>();
        for (Question question : entries) {
            String term = question.title.strip();
            String key = Normalizer.normalize(term, Normalizer.Form.NFC).toLowerCase(Locale.ROOT);
            String video = question.videoUrl;
            if (!term.isEmpty() && video.matches("/videos/vsl/[A-Za-z0-9_-]+\\.mp4")
                && !terms.contains(key) && videos.add(video)) {
                terms.add(key);
                signs.add(new Sign(question.id, term, video));
            }
        }
        return signs;
    }

    private List<Context> contexts(List<Sign> signs) {
        Map<Long, Sign> byId = new HashMap<>();
        signs.forEach(sign -> byId.put(sign.id(), sign));
        List<PracticeContextPrompt> prompts = db.list(PracticeContextPrompt.class,
            "select p from PracticeContextPrompt p join fetch p.question where p.active = true order by p.id",
            Map.of(), Integer.MAX_VALUE);
        return prompts.stream()
            .filter(prompt -> byId.containsKey(prompt.question.id))
            .map(prompt -> new Context(byId.get(prompt.question.id), prompt.prompt, prompt.explanation))
            .distinct()
            .toList();
    }

    private static List<Integer> available(Game game, int signs, int contexts) {
        if (signs < 4) {
            return List.of();
        }
        int available = game == Game.CONTEXT ? contexts : signs;
        return ROUND_COUNTS.stream().filter(count -> count <= available).toList();
    }

    private static <T> List<T> shuffled(List<T> values) {
        var copy = new ArrayList<>(values);
        Collections.shuffle(copy);
        return copy;
    }

    private static Choice choice(Sign sign) {
        return new Choice(UUID.randomUUID(), sign);
    }

    private static Item item(Choice choice) {
        return new Item(UUID.randomUUID(), choice.sign(), choice.id());
    }
}
