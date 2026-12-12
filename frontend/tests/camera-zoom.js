import { createZoomedCameraStream } from "../src/services/cameraZoom.js";

const results = document.getElementById("results");
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const sourceCanvas = document.createElement("canvas");
sourceCanvas.width = 640;
sourceCanvas.height = 480;
const sourceContext = sourceCanvas.getContext("2d");
const drawSource = () => {
  sourceContext.fillStyle = "#f00";
  sourceContext.fillRect(0, 0, 640, 480);
  sourceContext.fillStyle = "#00f";
  sourceContext.fillRect(160, 120, 320, 240);
};
drawSource();
const timer = setInterval(drawSource, 40);
const source = sourceCanvas.captureStream(25);
const zoom = { current: 1 };
let processed;
try {
  processed = await createZoomedCameraStream(source, zoom);
  if (!processed.supportsZoom) throw new Error("Canvas stream zoom is unavailable");
  const preview = document.createElement("video");
  preview.muted = true;
  preview.playsInline = true;
  preview.srcObject = processed.stream;
  await preview.play();
  const sampleCanvas = document.createElement("canvas");
  sampleCanvas.width = 640;
  sampleCanvas.height = 480;
  const sampleContext = sampleCanvas.getContext("2d");
  const corner = async () => {
    await delay(250);
    sampleContext.drawImage(preview, 0, 0);
    return [...sampleContext.getImageData(10, 10, 1, 1).data];
  };
  const normal = await corner();
  zoom.current = 2;
  const enlarged = await corner();
  if (!(normal[0] > 200 && normal[2] < 50 && enlarged[2] > 200 && enlarged[0] < 50)) {
    throw new Error(`Preview did not crop: 1x=${normal}, 2x=${enlarged}`);
  }

  const recorder = new MediaRecorder(processed.stream, {
    mimeType: MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
      ? "video/webm;codecs=vp8"
      : "video/webm",
  });
  const chunks = [];
  recorder.ondataavailable = (event) => chunks.push(event.data);
  await new Promise((resolve) => {
    recorder.onstop = resolve;
    recorder.start();
    setTimeout(() => recorder.stop(), 350);
  });
  if (chunks.reduce((sum, chunk) => sum + chunk.size, 0) === 0) {
    throw new Error("Recorder produced an empty zoomed clip");
  }
  results.textContent = "PASS preview 1×/2× and nonempty recorded clip";
  preview.pause();
  preview.srcObject = null;
} catch (error) {
  results.textContent = `FAIL ${error.message}`;
} finally {
  processed?.stop();
  source.getTracks().forEach((track) => track.stop());
  clearInterval(timer);
}
