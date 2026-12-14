import { useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  SwitchCamera,
  CircleDot,
  Hand,
  Info,
  Signal,
  Sparkles,
} from "lucide-react";
import { pinchCameraZoom } from "../../services/cameraZoom";
import { handSign } from "../../services/handSign";

import "./CameraViewport.css";

const CameraViewport = ({
  phase,
  countdown,
  currentSign,
  signLabel,
  confidence,
  stream,
  cameraZoom = 1,
  zoomAvailable = false,
  onCameraZoom,
  cameraDevices = [],
  cameraDeviceId = "",
  onCameraDeviceChange,
  videoRef: externalVideoRef,
  lastFrame,
  cameraError,
  cameraOn,
  onOpenGuide,
  onRetry,
  openCameraAction,
  captureAction,
  framing,
  onFraming,
  mock = false,
}) => {
  const localVideoRef = useRef(null);
  const viewfinderRef = useRef(null);
  const pinch = useRef(null);
  const [pinching, setPinching] = useState(false);
  const [videoAspect, setVideoAspect] = useState(4 / 3);
  const videoRef = externalVideoRef ?? localVideoRef;

  /* Gắn luồng webcam vào <video> (dọn sạch srcObject khi tắt) */
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream ?? null;
    }
  }, [stream, videoRef]);

  useEffect(() => {
    if (!stream || !onFraming) return;
    let stopped = false,
      timer,
      controller,
      warmed = false;
    const canvas = document.createElement("canvas");
    canvas.width = 480;
    const sample = async () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth) {
        timer = setTimeout(sample, 300);
        return;
      }
      canvas.height = Math.round((480 * video.videoHeight) / video.videoWidth);
      canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.7));
      if (stopped) return;
      controller = new AbortController();
      // Initial MediaPipe detector setup can take longer than a warm preview.
      const timeout = setTimeout(() => controller.abort(), warmed ? 4000 : 15000);
      try {
        if (!blob) throw new Error("Chưa đọc được camera.");
        const status = await handSign.framing(blob, controller.signal);
        if (!stopped) {
          warmed = true;
          onFraming(status);
        }
      } catch (error) {
        if (!stopped)
          onFraming({
            ready: false,
            message: controller.signal.aborted
              ? "AI phản hồi quá lâu · Đang thử kết nối lại…"
              : error.status === 401
                ? "Phiên đăng nhập đã hết hạn · Hãy đăng nhập lại."
                : "Chưa kiểm tra được vị trí · Đang thử kết nối lại AI…",
          });
      } finally {
        clearTimeout(timeout);
        if (!stopped) timer = setTimeout(sample, 650);
      }
    };
    void sample();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
    };
  }, [stream, onFraming, videoRef]);

  const isActive = phase === "recording";
  const isCountdown = phase === "countdown";
  const isIdle = phase === "idle";
  const isPaused = phase === "paused";
  const showLastFrame = !!lastFrame && (phase === "processing" || phase === "result");
  const zoomLocked = phase === "countdown" || phase === "recording" || phase === "processing";

  useEffect(() => {
    const viewfinder = viewfinderRef.current;
    if (!viewfinder || !cameraOn || !zoomAvailable || !onCameraZoom || zoomLocked) return undefined;
    const distance = (touches) =>
      Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
    const begin = (event) => {
      if (event.touches.length !== 2) {
        pinch.current = null;
        setPinching(false);
        return;
      }
      event.preventDefault();
      pinch.current = { zoom: cameraZoom, distance: distance(event.touches) };
      setPinching(true);
    };
    const move = (event) => {
      if (event.touches.length !== 2 || !pinch.current) return;
      event.preventDefault();
      onCameraZoom(
        pinchCameraZoom(pinch.current.zoom, pinch.current.distance, distance(event.touches)),
      );
    };
    const end = (event) => {
      if (event.type === "touchcancel" || event.touches.length < 2) {
        pinch.current = null;
        setPinching(false);
      }
    };
    viewfinder.addEventListener("touchstart", begin, { passive: false });
    viewfinder.addEventListener("touchmove", move, { passive: false });
    viewfinder.addEventListener("touchend", end);
    viewfinder.addEventListener("touchcancel", end);
    return () => {
      viewfinder.removeEventListener("touchstart", begin);
      viewfinder.removeEventListener("touchmove", move);
      viewfinder.removeEventListener("touchend", end);
      viewfinder.removeEventListener("touchcancel", end);
    };
  }, [cameraOn, zoomAvailable, onCameraZoom, zoomLocked, cameraZoom]);

  function updateVideoAspect(event) {
    const video = event.currentTarget;
    if (video.videoWidth && video.videoHeight) setVideoAspect(video.videoWidth / video.videoHeight);
  }

  const confidenceLabel = confidence >= 85 ? "HIGH" : confidence >= 60 ? "MEDIUM" : "LOW";

  return (
    <div className="cam-capture-panel">
      <div
        className={`cam-viewport ${cameraOn ? `cam-viewport--${framing?.ready ? "ready" : "adjust"}` : ""}`}
      >
        <div className="cam-viewport__hud">
          {/* ---- Top-left status pills ---- */}
          <div className="cam-viewport__badges-top">
            {showLastFrame ? (
              <span className="cam-viewport__badge cam-viewport__badge--camera">
                <Camera size={13} strokeWidth={2.2} />
                Khung hình cuối
              </span>
            ) : cameraOn ? (
              <span
                className={`cam-viewport__badge cam-viewport__badge--camera ${
                  isIdle ? "cam-viewport__badge--waiting" : "cam-viewport__badge--active"
                }`}
              >
                <Camera size={13} strokeWidth={2.2} />
                {isIdle ? "Đang chờ" : "Đang bật"}
              </span>
            ) : (
              <span className="cam-viewport__badge cam-viewport__badge--camera cam-viewport__badge--off">
                <CameraOff size={13} strokeWidth={2.2} />
                Đang tắt
              </span>
            )}

            {isActive && (
              <span className="cam-viewport__badge cam-viewport__badge--recording">
                <span className="cam-viewport__rec-dot" />
                {mock ? "Phiên demo" : "Đang ghi hình"}
              </span>
            )}

            {mock && (isActive || isCountdown) && (
              <span className="cam-viewport__badge cam-viewport__badge--processing">
                <Sparkles size={13} strokeWidth={2} />
                Chế độ demo
              </span>
            )}

            {isPaused && (
              <span className="cam-viewport__badge cam-viewport__badge--paused">
                <CircleDot size={13} strokeWidth={2.2} />
                Paused
              </span>
            )}
          </div>
          <div className="cam-viewport__hud-actions">
            {cameraOn && cameraDevices.length > 1 && onCameraDeviceChange && (
              <button
                type="button"
                className="cam-viewport__hud-button"
                disabled={zoomLocked}
                aria-label="Đổi camera"
                title="Đổi camera"
                onClick={() => {
                  const index = cameraDevices.findIndex(
                    (device) => device.deviceId === cameraDeviceId,
                  );
                  onCameraDeviceChange(cameraDevices[(index + 1) % cameraDevices.length].deviceId);
                }}
              >
                <SwitchCamera size={20} />
              </button>
            )}
          </div>
        </div>

        {/* ---- Video / Camera area ---- */}
        <div
          className="cam-viewport__video"
          ref={viewfinderRef}
          style={{ "--camera-aspect": videoAspect }}
          tabIndex={cameraOn && zoomAvailable ? 0 : undefined}
          role="group"
          aria-label="Khung camera. Chụm hoặc tách hai ngón để thu phóng; bàn phím dùng dấu cộng hoặc trừ."
          onKeyDown={(event) => {
            if (!cameraOn || !zoomAvailable || !onCameraZoom || zoomLocked) return;
            const direction = ["+", "="].includes(event.key) ? 1 : event.key === "-" ? -1 : 0;
            if (direction) {
              event.preventDefault();
              onCameraZoom(Math.round((cameraZoom + direction * 0.1) * 10) / 10);
            }
          }}
        >
          {pinching && !zoomLocked && cameraOn && (
            <output className="cam-viewport__pinch-level" aria-live="polite">
              {cameraZoom.toFixed(1)}×
            </output>
          )}
          {/* Luồng webcam thực */}
          <video
            ref={videoRef}
            onLoadedMetadata={updateVideoAspect}
            onResize={updateVideoAspect}
            autoPlay
            playsInline
            muted
            className="cam-viewport__video-element"
          />
          {showLastFrame && (
            <img
              src={lastFrame}
              alt="Khung hình cuối của lượt thực hiện vừa kết thúc"
              className="cam-viewport__video-element"
            />
          )}

          {/* Dark overlay with gradient */}
          <div className="cam-viewport__video-bg" />

          <span className="cam-viewport__corners" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          {cameraOn && framing?.hands?.length > 0 && (
            <svg
              className="cam-viewport__skeleton"
              viewBox={`0 0 ${framing.frameAspect || 4 / 3} 1`}
              aria-hidden="true"
            >
              {framing.hands.map((hand, index) => (
                <g key={index}>
                  {[
                    [0, 1, 2, 3, 4],
                    [0, 5, 6, 7, 8],
                    [5, 9, 10, 11, 12],
                    [9, 13, 14, 15, 16],
                    [13, 17, 18, 19, 20],
                    [17, 0],
                  ].map((chain, edge) => (
                    <polyline
                      key={edge}
                      points={chain
                        .map(
                          (joint) =>
                            `${hand[joint][0] * (framing.frameAspect || 4 / 3)},${hand[joint][1]}`,
                        )
                        .join(" ")}
                    />
                  ))}
                  {hand.map(([x, y], joint) => (
                    <circle key={joint} cx={x * (framing.frameAspect || 4 / 3)} cy={y} r=".009" />
                  ))}
                </g>
              ))}
            </svg>
          )}

          {/* Camera bị từ chối / lỗi */}
          {cameraError && (
            <div className="cam-viewport__error">
              <CameraOff size={28} strokeWidth={1.8} />
              <p>{cameraError}</p>
              <p>
                Chrome/Edge: mở biểu tượng cài đặt cạnh địa chỉ → Quyền trang web → Camera → Cho
                phép. Firefox/Safari: mở cài đặt trang web và cho phép Camera.
              </p>
              <button type="button" onClick={onRetry}>
                Thử lại
              </button>
            </div>
          )}

          {/* Camera tắt / chờ kích hoạt */}
          {!cameraOn && !cameraError && !showLastFrame && phase !== "idle" && (
            <div className="cam-viewport__camera-off">
              <Camera size={30} strokeWidth={1.5} />
              <p>
                {phase === "processing"
                  ? "Video đã gửi · AI đang chấm điểm"
                  : "Nhấn Mở camera để căn chỉnh vị trí"}
              </p>
            </div>
          )}

          {(phase === "idle" || phase === "preview") && !cameraError && (
            <div className="cam-viewport__guide">
              <div className="cam-viewport__outline" aria-hidden="true">
                <span />
                <span />
                <Hand size={35} strokeDasharray="3 4" />
                <Hand size={35} strokeDasharray="3 4" />
              </div>
              {!cameraOn && <p>Đưa đầu và hai bàn tay vào khung hình</p>}
            </div>
          )}
          {/* Centre countdown overlay */}
          {isCountdown && countdown > 0 && (
            <div className="cam-viewport__countdown" key={countdown}>
              <span className="cam-viewport__countdown-label">Chuẩn bị…</span>
              <span className="cam-viewport__countdown-num">{countdown}</span>
            </div>
          )}

          {/* Centre "Start" prompt when idle (chỉ khi camera đã bật) */}
          {isIdle && cameraOn && !cameraError && (
            <div className="cam-viewport__idle-prompt">
              <p>Nhấn &quot;Bắt đầu&quot; để bắt đầu luyện tập</p>
            </div>
          )}

          {/* Paused overlay */}
          {isPaused && (
            <div className="cam-viewport__paused-overlay">
              <CircleDot size={42} strokeWidth={1.6} />
              <p>Tạm dừng</p>
            </div>
          )}
        </div>

        {cameraOn && (
          <div className="cam-viewport__framing" role="status">
            <span className="cam-viewport__status-dot" aria-hidden="true" />
            <span>
              {framing?.ready
                ? "Vị trí phù hợp · Giữ đầu và hai vai trong khung"
                : framing?.message || "Đang kiểm tra mặt và hai vai…"}
            </span>
          </div>
        )}

        {/* ---- Bottom-left sign info (clickable -> mở đề bài) ---- */}
        <button
          type="button"
          className="cam-viewport__sign-info"
          onClick={onOpenGuide}
          aria-label="Xem hướng dẫn ký hiệu"
        >
          <span className="cam-viewport__sign-quote">&quot;{currentSign}&quot;</span>
          <span className="cam-viewport__sign-label">{signLabel}</span>
          <span className="cam-viewport__sign-icon">
            <Info size={13} strokeWidth={2.4} />
          </span>
        </button>

        {/* ---- Bottom-right confidence ---- */}
        {confidence != null && (isActive || isPaused) && (
          <div className="cam-viewport__confidence">
            <span className="cam-viewport__conf-label">CONF</span>
            <Signal
              size={15}
              strokeWidth={2.2}
              className={`cam-viewport__conf-icon cam-viewport__conf-icon--${confidenceLabel.toLowerCase()}`}
            />
            <span
              className={`cam-viewport__conf-value cam-viewport__conf-value--${confidenceLabel.toLowerCase()}`}
            >
              {confidenceLabel}
            </span>
          </div>
        )}
      </div>
      {(captureAction || openCameraAction) && (
        <div className="cam-capture-panel__actions">{captureAction || openCameraAction}</div>
      )}
    </div>
  );
};

export default CameraViewport;
