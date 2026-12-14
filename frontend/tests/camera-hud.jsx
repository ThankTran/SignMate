import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { createZoomedCameraStream } from "../src/services/cameraZoom";
import CameraViewport from "../src/components/AiPractice/CameraViewport";
import "../src/index.css";
import "../src/pages/AiPracticePage/AiPracticePage.css";
function Fixture() {
  const [zoom, setZoom] = useState(1);
  const [stream, setStream] = useState(null);
  const zoomRef = useRef(1);
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = new URLSearchParams(location.search).has("portrait") ? 480 : 640;
    canvas.height = new URLSearchParams(location.search).has("portrait") ? 640 : 480;
    const context = canvas.getContext("2d");
    const paint = () => {
      context.fillStyle = "#25636a";
      context.fillRect(0, 0, canvas.width, canvas.height);
    };
    paint();
    const source = canvas.captureStream(25);
    const timer = setInterval(paint, 40);
    let cancelled = false,
      zoomed;
    createZoomedCameraStream(source, zoomRef, {
      aspectRatio: matchMedia("(max-width:768px)").matches ? 4 / 5 : undefined,
    }).then((session) => {
      zoomed = session;
      if (cancelled) session.stop();
      else setStream(session.stream);
    });
    return () => {
      cancelled = true;
      zoomed?.stop();
      clearInterval(timer);
      source.getTracks().forEach((track) => track.stop());
    };
  }, []);
  const [device, setDevice] = useState("front");
  const [phase, setPhase] = useState(
    new URLSearchParams(location.search).get("phase") || "preview",
  );
  return (
    <main className="ai-practice" style={{ padding: 16 }}>
      <div className="practice-room">
        <div className="practice-room__nav">
          <button className="practice-secondary">← Trở về</button>
          <span className="practice-step">Câu 1 / 3</span>
        </div>
        <aside className="practice-question">
          <p>Tình huống: Chào người bạn mới</p>
          <h2>Ký hiệu: Chào</h2>
          <details>
            <summary className="practice-demo-preview">Xem video mẫu</summary>
          </details>
        </aside>
        <section className="practice-stage">
          <CameraViewport
            phase={phase}
            countdown={3}
            stream={stream}
            cameraOn
            currentSign="Chào"
            signLabel="Lượt thực hiện"
            framing={{ ready: true }}
            cameraZoom={zoom}
            zoomAvailable
            onCameraZoom={(value) => {
              zoomRef.current = value;
              setZoom(value);
            }}
            cameraDevices={[
              { deviceId: "front", label: "Camera trước" },
              { deviceId: "back", label: "Camera sau" },
            ]}
            cameraDeviceId={device}
            onCameraDeviceChange={setDevice}
            captureAction={
              <button
                className={`practice-primary practice-record-control ${phase === "recording" ? "is-recording" : ""}`}
                style={{ "--record-progress": "26.7%" }}
                onClick={() => setPhase(phase === "recording" ? "recorded" : "countdown")}
              >
                <span
                  className={phase === "recording" ? "practice-record-stop" : "practice-record-dot"}
                  aria-hidden="true"
                />
                <span>{phase === "recording" ? "Dừng quay (00:04 / 00:15)" : "Bắt đầu quay"}</span>
              </button>
            }
          />
          <p className="practice-camera-note">
            Mẹo: Lùi xa khoảng 1m để lấy trọn hai vai và bàn tay.
          </p>
          <output id="zoom-level" hidden>
            {zoom}
          </output>
          <output id="selected-camera" hidden>
            {device}
          </output>
        </section>
      </div>
    </main>
  );
}
createRoot(document.getElementById("root")).render(<Fixture />);
