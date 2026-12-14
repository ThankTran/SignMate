import assert from "node:assert/strict";
import test from "node:test";
import { placeOrderToken } from "../src/utils/orderAnswer.js";

test("dropping into slot 4 preserves empty slots 1 to 3", () => {
  assert.deepEqual(placeOrderToken([], "four", 4, 3), [null, null, null, "four"]);
});
test("select fills the first empty slot without moving a placed video", () => {
  assert.deepEqual(placeOrderToken([null, null, null, "four"], "one", 4), [
    "one",
    null,
    null,
    "four",
  ]);
});
test("dropping into an occupied slot or duplicating a token preserves the answer", () => {
  const value = ["one", null, null, "four"];
  assert.deepEqual(placeOrderToken(value, "two", 4, 3), value);
  assert.deepEqual(placeOrderToken(value, "four", 4, 1), value);
  assert.deepEqual(value, ["one", null, null, "four"]);
});
test("filling remaining slots produces the exact positional answer", () => {
  let value = placeOrderToken([], "four", 4, 3);
  value = placeOrderToken(value, "two", 4, 1);
  value = placeOrderToken(value, "one", 4);
  value = placeOrderToken(value, "three", 4);
  assert.deepEqual(value, ["one", "two", "three", "four"]);
});
