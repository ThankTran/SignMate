package com.signmate.api;

import com.signmate.service.AiPracticeExamService;
import java.util.UUID;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/ai-practice")
public class AiPracticeExamController {
    private final AiPracticeExamService exams;

    public AiPracticeExamController(AiPracticeExamService exams) {
        this.exams = exams;
    }

    public record Create(String goal, UUID retryQuestion) {}
    public record Advance(UUID questionId, boolean skip) {}

    @GetMapping
    public AiPracticeExamService.Exam latest() {
        return exams.latest();
    }

    @GetMapping("/overview")
    public AiPracticeExamService.Overview overview() {
        return exams.overview();
    }

    @PostMapping
    public AiPracticeExamService.Exam create(@RequestBody Create body) {
        return exams.create(body.goal(), body.retryQuestion());
    }

    @PostMapping("/{id}/advance")
    public AiPracticeExamService.Exam advance(@PathVariable UUID id, @RequestBody Advance body) {
        return exams.advance(id, body.questionId(), body.skip());
    }

    @PostMapping("/{id}/abandon")
    public AiPracticeExamService.Exam abandon(@PathVariable UUID id) {
        return exams.abandon(id);
    }
}
