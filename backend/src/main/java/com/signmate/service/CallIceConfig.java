package com.signmate.service;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

@Service
public class CallIceConfig {

    private final List<String> urls;
    private final String secret;
    private final String username;
    private final String credential;
    private final String policy;

    public CallIceConfig(
        @Value("${TURN_URL:}") String url,
        @Value("${TURN_SHARED_SECRET:}") String secret,
        @Value("${TURN_USERNAME:}") String username,
        @Value("${TURN_CREDENTIAL:}") String credential,
        @Value("${TURN_ICE_TRANSPORT_POLICY:all}") String policy
    ) {
        this.urls = Arrays.stream(url.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
        this.secret = secret;
        this.username = username;
        this.credential = credential;
        this.policy = policy;
        if (!Set.of("all", "relay").contains(policy)) {
            throw new IllegalArgumentException("TURN_ICE_TRANSPORT_POLICY must be all or relay");
        }
        if (urls.stream().anyMatch(s -> !s.matches("turns?:[^\\s]+"))) {
            throw new IllegalArgumentException("TURN_URL must contain comma-separated turn: or turns: URLs");
        }
        if (!urls.isEmpty() && secret.isBlank() && (username.isBlank() || credential.isBlank())) {
            throw new IllegalArgumentException("TURN requires TURN_SHARED_SECRET or TURN_USERNAME and TURN_CREDENTIAL");
        }
        if (urls.isEmpty() && policy.equals("relay")) {
            throw new IllegalArgumentException("Relay-only calls require TURN_URL");
        }
    }

    public Map<String, Object> configuration(String userId) {
        List<Map<String, Object>> servers = new ArrayList<>();
        servers.add(Map.of("urls", "stun:stun.l.google.com:19302"));
        if (!urls.isEmpty()) {
            String user = username;
            String password = credential;
            if (!secret.isBlank()) {
                // Coturn TURN REST credentials: the shared secret never leaves the backend.
                user = Instant.now().plusSeconds(86400).getEpochSecond() + ":" + userId;
                try {
                    Mac mac = Mac.getInstance("HmacSHA1");
                    mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA1"));
                    password = Base64.getEncoder().encodeToString(mac.doFinal(user.getBytes(StandardCharsets.UTF_8)));
                } catch (java.security.GeneralSecurityException failure) {
                    throw new IllegalStateException("Cannot generate TURN credentials", failure);
                }
            }
            servers.add(Map.of("urls", urls, "username", user, "credential", password));
        }
        return Map.of("iceServers", servers, "iceTransportPolicy", policy);
    }
}
