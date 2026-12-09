package com.signmate.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.signmate.api.ApiException;
import java.time.Duration;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.multipart.MultipartFile;

@Service
public class HandSignGrader {
    private final RestClient client;

    public HandSignGrader(@Value("${app.store.grader-url:http://127.0.0.1:8002}") String url) {
        var factory = AiServiceHttp.requestFactory(Duration.ofSeconds(4), Duration.ofSeconds(120));
        client = RestClient.builder().baseUrl(url).requestFactory(factory).build();
    }

    public List<String> labels() {
        try {
            var labels = client.get().uri("/lessons").retrieve().body(new ParameterizedTypeReference<List<String>>() {});
            return labels == null ? List.of() : labels;
        } catch (RestClientException failure) {
            throw unavailable("Chưa kết nối được danh mục HandSign. Vui lòng tạo đề lại.");
        }
    }

    public JsonNode evaluate(String label, MultipartFile video) {
        if (video.isEmpty() || video.getSize() > 25L * 1024 * 1024 || label.isBlank() || label.length() > 100) {
            throw ApiException.badRequest("Clip hoặc ký hiệu không hợp lệ.");
        }
        var form = new LinkedMultiValueMap<String, Object>();
        form.add("label", label);
        form.add("video", video.getResource());
        JsonNode result;
        try {
            result = client.post().uri("/evaluate").contentType(MediaType.MULTIPART_FORM_DATA)
                .body(form).retrieve().body(JsonNode.class);
        } catch (HttpClientErrorException error) {
            throw ApiException.badRequest("HandSign chưa thể chấm clip này. Lượt luyện của bạn chưa bị trừ.");
        } catch (RestClientException error) {
            throw unavailable("Chưa kết nối được HandSign. Lượt luyện của bạn chưa bị trừ.");
        }
        if (result == null || !result.isObject()) {
            throw unavailable("HandSign chưa trả về kết quả.");
        }
        return result;
    }

    public static boolean scored(JsonNode result) {
        return !"not_scored".equals(result.path("status").asText()) && result.path("form").path("score").isNumber();
    }

    private ApiException unavailable(String message) {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "STORE_GRADER_UNAVAILABLE", message);
    }
}
