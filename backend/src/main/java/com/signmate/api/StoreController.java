package com.signmate.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.signmate.service.StoreService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Duration;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.client.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/api/v1/store")
public class StoreController {
    private final StoreService store;
    private final RestClient grader;

    public StoreController(StoreService store, @Value("${app.store.grader-url:http://127.0.0.1:8002}") String graderUrl) {
        this.store = store;
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(4));
        factory.setReadTimeout(Duration.ofSeconds(120));
        grader = RestClient.builder().baseUrl(graderUrl).requestFactory(factory).build();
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
    public PracticeResult practice(@RequestParam String label, @RequestParam MultipartFile video) {
        if (video.isEmpty() || video.getSize() > 25L * 1024 * 1024 || label.isBlank() || label.length() > 100) {
            throw ApiException.badRequest("Clip hoặc ký hiệu không hợp lệ.");
        }
        store.requireAttempt();
        var form = new LinkedMultiValueMap<String, Object>();
        form.add("label", label);
        form.add("video", video.getResource());
        JsonNode result;
        try {
            result = grader.post().uri("/evaluate").contentType(MediaType.MULTIPART_FORM_DATA)
                .body(form).retrieve().body(JsonNode.class);
        } catch (HttpClientErrorException error) {
            throw ApiException.badRequest("HandSign chưa thể chấm clip này. Vui lòng quay lại.");
        } catch (RestClientException error) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "STORE_GRADER_UNAVAILABLE", "Chưa kết nối được HandSign. Lượt luyện chưa bị trừ.");
        }
        if (result == null || !result.isObject()) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "STORE_GRADER_UNAVAILABLE", "HandSign chưa trả về kết quả.");
        }
        boolean scored = !"not_scored".equals(result.path("status").asText()) && result.path("form").path("score").isNumber();
        return new PracticeResult(result, scored ? store.recordGradedAttempt() : store.state());
    }
}
