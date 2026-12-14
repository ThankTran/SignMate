import test from "node:test";
import assert from "node:assert/strict";
import { cameraZoomCrop, pinchCameraZoom } from "../src/services/cameraZoom.js";

test("camera zoom crops the center at 1x and 2x", () => {
  assert.deepEqual(cameraZoomCrop(640, 480, 1), [0, 0, 640, 480]);
  assert.deepEqual(cameraZoomCrop(640, 480, 2), [160, 120, 320, 240]);
  assert.deepEqual(cameraZoomCrop(640, 480, 3), [160, 120, 320, 240]);
});

test("two-finger zoom scales continuously from the initial gesture and clamps to 1–2x", () => {
  assert.equal(pinchCameraZoom(1, 100, 150), 1.5);
  assert.equal(pinchCameraZoom(1.5, 100, 80), 1.2);
  assert.equal(pinchCameraZoom(1, 100, 500), 2);
  assert.equal(pinchCameraZoom(1.5, 100, 10), 1);
  assert.equal(pinchCameraZoom(1.5, 0, 100), 1.5);
});

test("mobile 4:5 recording preserves full width of portrait sources and crops landscape consistently", () => {
  assert.deepEqual(cameraZoomCrop(720, 1280, 1, 4/5), [0,190,720,900]);
  assert.deepEqual(cameraZoomCrop(640, 480, 1, 4/5), [128,0,384,480]);
  assert.deepEqual(cameraZoomCrop(720, 1280, 2, 4/5), [180,415,360,450]);
});
