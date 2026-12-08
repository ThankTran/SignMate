package com.signmate.api;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestClient;
import org.springframework.web.multipart.MultipartHttpServletRequest;

@Profile("vercel")
@RestController
public class AiGatewayController {
    public static final String[] PUBLIC_READS = {
        "/handsign/lessons", "/handsign/samples/*", "/vsl/health",
        "/vsl/api/v1/models/vsl/status", "/vsl/api/v1/models/speech/status",
        "/vsl/api/v1/vocabulary/summary", "/vsl/api/v1/vocabulary/search",
        "/vsl/api/v1/vocabulary/word/*", "/vsl/api/v1/videos/clips/*",
        "/vsl/api/v1/videos/recognition/*"
    };

    public static final Set<String> MULTIPART_ROUTES = Set.of(
        "/handsign/framing", "/handsign/evaluate",
        "/vsl/api/v1/translate/speech-to-vsl-video", "/vsl/api/v1/translate/video-to-text"
    );

    private static final Set<String> JSON_ROUTES = Set.of(
        "/vsl/api/v1/translate/segment-sentence", "/vsl/api/v1/translate/text-to-vsl-video"
    );
    private static final List<Pattern> READ_ROUTES = java.util.Arrays.stream(PUBLIC_READS)
        .map(path -> Pattern.compile(path.replace("*", "[^/]+"))).toList();

    private static final Logger LOG = LoggerFactory.getLogger(AiGatewayController.class);

    private final String handsign;
    private final String vsl;
    private final RestClient client;

    public AiGatewayController(
        @Value("${HANDSIGN_API_URL}") String handsign,
        @Value("${VSL_API_URL}") String vsl
    ) {
        this.handsign = handsign.replaceAll("/+$", "");
        this.vsl = vsl.replaceAll("/+$", "");
        var factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(5));
        factory.setReadTimeout(Duration.ofSeconds(110));
        client = RestClient.builder().requestFactory(factory).build();
    }

    @RequestMapping(path = {"/handsign/**", "/vsl/**"},
        method = {RequestMethod.GET, RequestMethod.HEAD, RequestMethod.POST})
    public void forward(HttpServletRequest request, HttpServletResponse response) throws IOException {
        String path = request.getRequestURI();
        HttpMethod method = HttpMethod.valueOf(request.getMethod());
        boolean upload = method == HttpMethod.POST && MULTIPART_ROUTES.contains(path);
        boolean json = method == HttpMethod.POST && JSON_ROUTES.contains(path);
        boolean read = (method == HttpMethod.GET || method == HttpMethod.HEAD)
            && READ_ROUTES.stream().anyMatch(pattern -> pattern.matcher(path).matches());
        if (!upload && !json && !read) {
            response.sendError(404);
            return;
        }

        boolean isHandsign = path.startsWith("/handsign/");
        String service = isHandsign ? "handsign" : "fast-api-trans-vsl";
        String query = request.getQueryString();
        URI target = URI.create((isHandsign ? handsign : vsl)
            + path.substring(isHandsign ? "/handsign".length() : "/vsl".length())
            + (query == null ? "" : "?" + query));
        var outgoing = client.method(method).uri(target);
        String range = request.getHeader(HttpHeaders.RANGE);
        if (read && range != null) {
            outgoing.header(HttpHeaders.RANGE, range);
        }

        if (upload) {
            if (!(request instanceof MultipartHttpServletRequest multipart)) {
                response.sendError(415);
                return;
            }
            var body = new MultipartBodyBuilder();
            multipart.getMultiFileMap().forEach((name, files) -> files.forEach(file -> {
                var part = body.part(name, file.getResource());
                if (file.getContentType() != null) {
                    part.contentType(MediaType.parseMediaType(file.getContentType()));
                }
            }));
            multipart.getParameterMap().forEach((name, values) -> {
                for (String value : values) {
                    body.part(name, value);
                }
            });
            outgoing.contentType(MediaType.MULTIPART_FORM_DATA).body(body.build());
        } else if (json) {
            outgoing.contentType(MediaType.APPLICATION_JSON).body(request.getInputStream().readAllBytes());
        }

        try {
            outgoing.exchange((sent, received) -> {
                if (received.getStatusCode().is5xxServerError()) {
                    LOG.warn("AI service {} returned HTTP {}", service, received.getStatusCode().value());
                }
                response.setStatus(received.getStatusCode().value());
                for (String header : List.of(HttpHeaders.CONTENT_TYPE, HttpHeaders.CONTENT_RANGE,
                    HttpHeaders.ACCEPT_RANGES, HttpHeaders.CONTENT_LENGTH)) {
                    String value = received.getHeaders().getFirst(header);
                    if (value != null) {
                        response.setHeader(header, value);
                    }
                }
                if (method != HttpMethod.HEAD) {
                    received.getBody().transferTo(response.getOutputStream());
                }
                return null;
            });
        } catch (ResourceAccessException unavailable) {
            // The binding URL and underlying exception messages may contain credentials.
            LOG.warn("AI service {} transport error: {} ({})", service,
                unavailable.getMostSpecificCause().getClass().getSimpleName(),
                unavailable.getCause() == null ? "no cause" : unavailable.getCause().getClass().getSimpleName());
            if (!response.isCommitted()) {
                response.reset();
                response.sendError(502, "AI service unavailable");
            }
        }
    }
}
