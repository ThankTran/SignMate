import test from "node:test";
import assert from "node:assert/strict";
import { cameraZoomCrop } from "../src/services/cameraZoom.js";

test("camera zoom crops the center at 1x and 2x", () => {
  assert.deepEqual(cameraZoomCrop(640, 480, 1), [0, 0, 640, 480]);
  assert.deepEqual(cameraZoomCrop(640, 480, 2), [160, 120, 320, 240]);
  assert.deepEqual(cameraZoomCrop(640, 480, 3), [160, 120, 320, 240]);
});
