import assert from "node:assert/strict";
import test from "node:test";
import { aiGatewayHeaders } from "../src/services/aiGateway.js";

test("AI posts on the app origin include the saved session token", () => {
  const original = globalThis.sessionStorage;
  globalThis.sessionStorage = {
    getItem: () => JSON.stringify({ token: "test-session-token" }),
  };
  try {
    assert.deepEqual(aiGatewayHeaders("/handsign", "POST"), {
      Authorization: "Bearer test-session-token",
    });
    assert.deepEqual(aiGatewayHeaders("/vsl", "POST"), {
      Authorization: "Bearer test-session-token",
    });
    assert.deepEqual(aiGatewayHeaders("https://other.example", "POST"), {});
    assert.deepEqual(aiGatewayHeaders("/handsign", "GET"), {});
  } finally {
    globalThis.sessionStorage = original;
  }
});

test("AI posts without a session do not send an authorization header", () => {
  const original = globalThis.sessionStorage;
  globalThis.sessionStorage = { getItem: () => null };
  try {
    assert.deepEqual(aiGatewayHeaders("/handsign", "POST"), {});
  } finally {
    globalThis.sessionStorage = original;
  }
});
