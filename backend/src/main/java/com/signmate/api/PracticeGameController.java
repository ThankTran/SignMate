package com.signmate.api;

import com.signmate.domain.GamePracticeSession.Game;
import com.signmate.service.PracticeGameCatalog.GameOptions;
import com.signmate.service.PracticeGameService;
import com.signmate.service.PracticeGameService.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/practice/games")
public class PracticeGameController {
    public record Start(@NotNull UUID requestId, @NotNull Game game, @NotNull Integer rounds) {}
    public record Answer(@NotNull UUID requestId, @NotNull UUID questionId, @NotNull UUID optionId) {}

    private final PracticeGameService practice;

    public PracticeGameController(PracticeGameService practice) {
        this.practice = practice;
    }

    @GetMapping
    public List<GameOptions> games() {
        return practice.games();
    }

    @PostMapping("/sessions")
    public SessionView start(@Valid @RequestBody Start request) {
        return practice.start(request.requestId(), request.game(), request.rounds());
    }

    @GetMapping("/sessions/{id}")
    public SessionView session(@PathVariable UUID id) {
        return practice.session(id);
    }

    @PostMapping("/sessions/{id}/answer")
    public AnswerView answer(@PathVariable UUID id, @Valid @RequestBody Answer request) {
        return practice.answer(id, request.requestId(), request.questionId(), request.optionId());
    }

    @PostMapping("/sessions/{id}/complete")
    public Result complete(@PathVariable UUID id) {
        return practice.complete(id);
    }

    @PostMapping("/sessions/{id}/abandon")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void abandon(@PathVariable UUID id) {
        practice.abandon(id);
    }

    @GetMapping("/sessions/{id}/result")
    public Result result(@PathVariable UUID id) {
        return practice.result(id);
    }

    @GetMapping("/history")
    public List<Summary> history(@RequestParam(required = false) Game game) {
        return practice.history(game);
    }
}
