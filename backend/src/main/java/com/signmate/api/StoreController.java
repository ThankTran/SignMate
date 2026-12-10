package com.signmate.api;

import com.signmate.service.AiPracticeExamService;
import com.fasterxml.jackson.databind.JsonNode;
import com.signmate.service.StoreService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import com.signmate.service.HandSignGrader;
import java.util.UUID;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/store")
public class StoreController {
    private final StoreService store;
    private final HandSignGrader grader;
    private final AiPracticeExamService exams;

    public StoreController(StoreService store, HandSignGrader grader, AiPracticeExamService exams) {
        this.store = store;
        this.grader = grader;
        this.exams = exams;
    }

    public record Redeem(@NotBlank @Size(max = 40) String sku, UUID requestId, @Positive Integer expectedPrice) {}
    public record Sku(@NotBlank @Size(max = 40) String sku) {}
    public record PracticeResult(JsonNode result, StoreService.Store store) {}

    @GetMapping
    public StoreService.Store state() { return store.state(); }

    @PostMapping("/redeem")
    public StoreService.Redemption redeem(@Valid @RequestBody Redeem request) {
        return store.redeem(request.sku(), request.requestId() == null ? UUID.randomUUID() : request.requestId(), request.expectedPrice());
    }

    @PostMapping("/equip")
    public StoreService.Store equip(@Valid @RequestBody Sku request) { return store.equip(request.sku()); }

    @PostMapping("/demo-use-ticket")
    public StoreService.Store useTicket(@Valid @RequestBody Sku request) { return store.useDemoTicket(request.sku()); }

    @PostMapping(value = "/practice", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Object practice(@RequestParam(required = false) String label, @RequestParam MultipartFile video,
                           @RequestParam(required = false) UUID examId,
                           @RequestParam(required = false) UUID questionId,
                           @RequestParam(required = false) UUID requestId) {
        if (examId != null || questionId != null || requestId != null) {
            if (examId == null || questionId == null || requestId == null) {
                throw ApiException.badRequest("Thiếu thông tin câu luyện.");
            }
            return exams.grade(examId, questionId, requestId, video);
        }
        if (label == null) {
            throw ApiException.badRequest("Thiếu ký hiệu cần chấm.");
        }
        store.requireAttempt();
        JsonNode result = grader.evaluate(label, video);
        return new PracticeResult(result, HandSignGrader.scored(result) ? store.recordGradedAttempt() : store.state());
    }
}
