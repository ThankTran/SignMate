import test from "node:test";
import assert from "node:assert/strict";
import { resolveRtcConfig } from "../src/services/videoCall/rtcConfig.js";

const server = {
  iceServers: [{ urls: ["turn:relay.example:3478"], username: "temporary", credential: "signed" }],
  iceTransportPolicy: "relay",
};

test("uses runtime server TURN credentials and relay policy without a frontend build", () => {
  assert.deepEqual(resolveRtcConfig(server), { ...server, bundlePolicy: "max-bundle" });
});
test("explicit local TURN override trims URL list and uses its credentials", () => {
  const config = resolveRtcConfig(server, {
    VITE_TURN_URL: " turn:local:3478?transport=udp, ,turns:local:5349 ",
    VITE_TURN_USERNAME: "local-user",
    VITE_TURN_CREDENTIAL: "local-pass",
    VITE_ICE_TRANSPORT_POLICY: "all",
  });
  assert.equal(config.iceTransportPolicy, "all");
  assert.deepEqual(config.iceServers[1], {
    urls: ["turn:local:3478?transport=udp", "turns:local:5349"],
    username: "local-user",
    credential: "local-pass",
  });
});
test("rejects relay-only without TURN and incomplete local credentials", () => {
  assert.throws(() => resolveRtcConfig({ iceServers: [], iceTransportPolicy: "relay" }), /TURN/);
  assert.throws(() => resolveRtcConfig(server, { VITE_TURN_URL: "turn:local" }), /TURN/);
});
