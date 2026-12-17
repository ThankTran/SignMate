package com.signmate;

import static org.assertj.core.api.Assertions.*;

import com.signmate.service.CallIceConfig;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.junit.jupiter.api.Test;

class CallIceConfigTest {

    @Test
    void generatesCoturnCompatibleCredentialsWithoutExposingSecret() throws Exception {
        String secret = "test-only-shared-secret";
        var config = new CallIceConfig(" turn:relay.example:3478?transport=udp, turn:relay.example:3478?transport=tcp ", secret, "", "", "relay");
        var response = config.configuration("user-123");
        var servers = (List<?>) response.get("iceServers");
        var turn = (Map<?, ?>) servers.get(1);
        String username = (String) turn.get("username");
        long expiry = Long.parseLong(username.split(":")[0]);
        assertThat(expiry).isBetween(Instant.now().plusSeconds(86390).getEpochSecond(), Instant.now().plusSeconds(86410).getEpochSecond());
        assertThat(username).endsWith(":user-123");
        Mac mac = Mac.getInstance("HmacSHA1");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA1"));
        assertThat(turn.get("credential")).isEqualTo(Base64.getEncoder().encodeToString(mac.doFinal(username.getBytes(StandardCharsets.UTF_8))));
        assertThat(response.get("iceTransportPolicy")).isEqualTo("relay");
        assertThat(response.toString()).doesNotContain(secret);
        assertThat((List<?>) turn.get("urls")).hasSize(2);
    }

    @Test
    void supportsProviderCredentialsAndStunOnlyDevelopment() {
        var response = new CallIceConfig("turns:relay.example:443?transport=tcp", "", "user", "pass", "all").configuration("id");
        var turn = (Map<?, ?>) ((List<?>) response.get("iceServers")).get(1);
        assertThat(turn.get("username")).isEqualTo("user");
        assertThat(turn.get("credential")).isEqualTo("pass");
        assertThat((List<?>) new CallIceConfig("", "", "", "", "all").configuration("id").get("iceServers")).hasSize(1);
    }

    @Test
    void rejectsIncompleteOrInvalidRelayConfiguration() {
        assertThatIllegalArgumentException().isThrownBy(() -> new CallIceConfig("", "", "", "", "relay"));
        assertThatIllegalArgumentException().isThrownBy(() -> new CallIceConfig("http://relay.example", "secret", "", "", "all"));
        assertThatIllegalArgumentException().isThrownBy(() -> new CallIceConfig("turn:relay.example", "", "", "", "all"));
        assertThatIllegalArgumentException().isThrownBy(() -> new CallIceConfig("", "", "", "", "invalid"));
    }
}
