package com.signmate.api;

import static org.assertj.core.api.Assertions.assertThat;

import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.mock.web.MockMultipartHttpServletRequest;

class AiGatewayMultipartTest {
    @Test
    void forwardsCameraFrameAsMultipartToHandSign() throws Exception {
        HttpServer upstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        AtomicReference<String> contentType = new AtomicReference<>();
        AtomicReference<String> body = new AtomicReference<>();
        upstream.createContext("/framing", exchange -> {
            contentType.set(exchange.getRequestHeaders().getFirst("Content-Type"));
            body.set(new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.ISO_8859_1));
            byte[] response = "{\"ready\":true}".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().add("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            exchange.getResponseBody().write(response);
            exchange.close();
        });
        upstream.start();
        try {
            String base = "http://127.0.0.1:" + upstream.getAddress().getPort();
            AiGatewayController gateway = new AiGatewayController(base, base);
            MockMultipartHttpServletRequest request = new MockMultipartHttpServletRequest();
            request.setMethod("POST");
            request.setRequestURI("/handsign/framing");
            request.addFile(new MockMultipartFile("image", "preview.jpg", "image/jpeg", "frame".getBytes(StandardCharsets.UTF_8)));
            MockHttpServletResponse response = new MockHttpServletResponse();

            gateway.forward(request, response);

            assertThat(response.getStatus()).isEqualTo(200);
            assertThat(response.getContentAsString()).isEqualTo("{\"ready\":true}");
            assertThat(contentType.get()).startsWith("multipart/form-data;").contains("boundary=");
            assertThat(body.get()).contains("name=\"image\"", "frame");
        } finally {
            upstream.stop(0);
        }
    }
}
