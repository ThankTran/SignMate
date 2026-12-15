import { createRequestLifecycle } from "../requestLifecycle";
import { useState, useRef, useEffect, useMemo } from "react";
import {
  Camera,
  Circle,
  Square,
  X,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Sparkles,
  Loader2,
  Sliders,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { mediaUploadLimitMib } from "../../../services/aiGateway";
import vslApi from "../../../services/vslApi";
import "./VideoToWordPanel.css";

const MAX_FILE_SIZE_MB = mediaUploadLimitMib() || 100;

export default function VideoToWordPanel({ draftVideo = null, onDraftChange }) {
  const [selectedFile, setSelectedFile] = useState(draftVideo);
  const [cameraStream, setCameraStream] = useState(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [minConfidence, setMinConfidence] = useState(0.35);
  const [result, setResult] = useState(null);
  const [errorState, setErrorState] = useState(null);
  const [previewError, setPreviewError] = useState("");
  const [showVocabList, setShowVocabList] = useState(true);
  const [recLabels, setRecLabels] = useState([]);
  const [vocabError, setVocabError] = useState("");
  const [vocabLoading, setVocabLoading] = useState(true);
  const [vocabAttempt, setVocabAttempt] = useState(0);

  const cameraVideoRef = useRef(null);
  const cameraStreamRef = useRef(null);
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const recordingStartRef = useRef(0);
  const requestRef = useRef(null);
  if (requestRef.current === null) requestRef.current = createRequestLifecycle();
  useEffect(() => {
    const requests = requestRef.current;
    return () => {
      requests.cancel();
      clearInterval(recordingTimerRef.current);
      if (recorderRef.current?.state === "recording") {
        recorderRef.current.onstop = null;
        recorderRef.current.stop();
      }
      cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (cameraVideoRef.current) cameraVideoRef.current.srcObject = cameraStream;
  }, [cameraStream]);

  // Derived preview URL
  const previewUrl = useMemo(() => {
    if (!selectedFile) return null;
    return URL.createObjectURL(selectedFile);
  }, [selectedFile]);

  useEffect(() => {
    return () => {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  // Load the 100 recognition labels
  useEffect(() => {
    let isMounted = true;
    vslApi
      .getVocabularySummary()
      .then((data) => {
        if (isMounted && data?.recognition_labels) {
          setRecLabels(data.recognition_labels);
        }
      })
      .catch((error) => {
        if (isMounted) setVocabError(error.message || "Không tải được danh sách cử chỉ.");
      })
      .finally(() => {
        if (isMounted) setVocabLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, [vocabAttempt]);

  // Sync draft
  useEffect(() => {
    onDraftChange?.(selectedFile);
  }, [selectedFile, onDraftChange]);

  const validateFile = (file) => {
    if (!file) return "Chưa có video để nhận diện.";
    const sizeMb = file.size / (1024 * 1024);
    if (sizeMb > MAX_FILE_SIZE_MB) {
      return `File quá lớn (${sizeMb.toFixed(1)} MB). Giới hạn tối đa là ${MAX_FILE_SIZE_MB} MB.`;
    }
    return null;
  };

  const handleRecordedFile = (file) => {
    const validationError = validateFile(file);
    if (validationError) {
      setErrorState({ message: validationError, code: "VALIDATION_ERROR" });
      return;
    }
    setErrorState(null);
    setResult(null);
    setSelectedFile(file);
  };

  const stopCamera = () => {
    cameraStreamRef.current?.getTracks().forEach((track) => track.stop());
    cameraStreamRef.current = null;
    setCameraStream(null);
  };

  const handleStartRecording = async () => {
    if (isRecording || selectedFile) return;
    setErrorState(null);
    setResult(null);
    try {
      let stream = cameraStreamRef.current;
      if (!stream) {
        if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
          throw new Error("Trình duyệt này chưa hỗ trợ quay video trực tiếp.");
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        cameraStreamRef.current = stream;
        setCameraStream(stream);
      }

      const mimeType = ["video/webm;codecs=vp8", "video/webm", "video/webm;codecs=vp9"]
        .find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        const type =
          recorder.mimeType || chunksRef.current.find((chunk) => chunk.type)?.type || "video/webm";
        const extension = type.includes("mp4") ? "mp4" : "webm";
        const recording = new Blob(chunksRef.current, { type });
        const file = new File([recording], `vsl-${Date.now()}.${extension}`, { type });
        stopCamera();
        if (file.size > 0) handleRecordedFile(file);
        else {
          setErrorState({
            message: "Video vừa quay chưa có dữ liệu. Vui lòng quay lại.",
            code: "EMPTY_RECORDING",
          });
        }
      };
      recorder.start(250);
      setRecordingSeconds(0);
      setIsRecording(true);
      recordingStartRef.current = Date.now();
      recordingTimerRef.current = window.setInterval(() => {
        const elapsed = Math.min(10, Math.floor((Date.now() - recordingStartRef.current) / 1000));
        setRecordingSeconds(elapsed);
        if (elapsed >= 10) handleStopRecording();
      }, 1000);
    } catch (error) {
      stopCamera();
      setErrorState({
        message:
          error.name === "NotAllowedError"
            ? "Bạn chưa cấp quyền sử dụng camera. Hãy cho phép camera trong trình duyệt rồi thử lại."
            : error.message || "Không thể mở camera. Vui lòng kiểm tra thiết bị và thử lại.",
        code: error.name || "CAMERA_ERROR",
      });
    }
  };

  const handleStopRecording = () => {
    clearInterval(recordingTimerRef.current);
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
    setIsRecording(false);
  };

  const handleRemoveFile = () => {
    setSelectedFile(null);
    setResult(null);
    setErrorState(null);
    setPreviewError("");
    setRecordingSeconds(0);
    stopCamera();
  };

  const handleRecognize = async () => {
    if (!selectedFile || isProcessing) return;

    const signal = requestRef.current.start();

    setIsProcessing(true);
    setErrorState(null);
    setResult(null);

    try {
      const data = await vslApi.translateVideoToText(selectedFile, {
        expectedSigns: 1, // Single word gesture prediction
        minConfidence,
        signal,
      });

      if (signal.aborted) return;
      const firstSeg = data.segments?.[0] || null;
      const predictedLabel = data.labels?.[0] || data.text || firstSeg?.label;
      const confidence = firstSeg?.confidence ?? null;
      const topPredictions = firstSeg?.top_predictions || [];

      setResult({
        predictedLabel,
        confidence,
        topPredictions,
        duration: data.duration_seconds,
        modelName: data.recognition_model,
        rawText: data.text,
      });
    } catch (err) {
      if (signal.aborted || err.name === "AbortError") return;

      console.error("Video recognition error:", err);
      let userMsg = err.message || "Quá trình nhận diện thất bại.";
      if (err.status === 422) {
        userMsg =
          "Không nhận diện được cử chỉ đạt ngưỡng tin cậy hoặc video không có đủ khung hình hợp lệ. Hãy thử quay lại rõ nét hơn hoặc hạ ngưỡng tin cậy.";
      } else if (err.status === 503) {
        userMsg =
          "Mô hình nhận diện VideoMAE đang tải hoặc chưa sẵn sàng. Vui lòng thử lại sau vài giây.";
      }

      setErrorState({
        message: userMsg,
        code: err.status || "SERVER_ERROR",
      });
    } finally {
      if (!signal.aborted) setIsProcessing(false);
    }
  };

  return (
    <div
      className="v2w-panel"
      role="tabpanel"
      id="panel-video-to-word"
      aria-labelledby="tab-video-to-word"
    >
      {/* Left column: Live camera & settings */}
      <div className="v2w-panel__left">
        {/* Live camera or recorded clip */}
        {!selectedFile ? (
          <div className="v2w-panel__camera-card">
            <div className="v2w-panel__preview-box">
              {cameraStream ? (
                <video
                  ref={cameraVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="v2w-panel__preview-video"
                  aria-label="Xem trước camera trực tiếp"
                />
              ) : (
                <div className="v2w-panel__camera-placeholder">
                  <Camera size={36} />
                  <span>Camera sẽ hiển thị ở đây</span>
                </div>
              )}
              {isRecording && (
                <span className="v2w-panel__recording-indicator">
                  <i /> Đang quay · 00:{String(recordingSeconds).padStart(2, "0")}
                </span>
              )}
            </div>
            <p className="v2w-panel__camera-hint">
              {cameraStream
                ? "Đặt tay trong khung hình rồi quay một cử chỉ dài 2–5 giây."
                : "Cho phép truy cập camera để quay trực tiếp cử chỉ VSL."}
            </p>
            <button
              type="button"
              className={`v2w-panel__recognize-btn ${isRecording ? "v2w-panel__record-btn--active" : ""}`}
              onClick={isRecording ? handleStopRecording : handleStartRecording}
              disabled={isProcessing}
            >
              {isRecording ? (
                <>
                  <Square size={17} fill="currentColor" /> Dừng quay
                </>
              ) : (
                <>
                  <Circle size={18} fill="currentColor" />
                  {cameraStream ? "Bắt đầu quay" : "Mở camera và quay"}
                </>
              )}
            </button>
          </div>
        ) : (
          /* Recorded clip preview */
          <div className="v2w-panel__file-card">
            <div className="v2w-panel__preview-box">
              {previewUrl && (
                <video
                  src={previewUrl}
                  autoPlay
                  controls
                  preload="auto"
                  playsInline
                  muted
                  className="v2w-panel__preview-video"
                  onLoadedMetadata={(event) => {
                    setPreviewError("");
                    event.currentTarget.currentTime = 0;
                  }}
                  onError={() =>
                    setPreviewError("Không phát được video vừa quay. Hãy quay lại và thử thêm lần nữa.")
                  }
                />
              )}
            </div>
            {previewError && (
              <p className="v2w-panel__preview-error" role="alert">
                {previewError}
              </p>
            )}

            <div className="v2w-panel__file-info">
              <div className="v2w-panel__file-meta">
                <Camera size={20} className="text-teal-600 shrink-0" />
                <div className="v2w-panel__file-names">
                  <span className="v2w-panel__file-name">Video vừa quay</span>
                  <span className="v2w-panel__file-size">
                    {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
                  </span>
                </div>
              </div>

              <div className="v2w-panel__file-actions">
                <button
                  type="button"
                  className="v2w-panel__action-btn"
                  onClick={handleRemoveFile}
                  disabled={isProcessing}
                >
                  Quay lại
                </button>
                <button
                  type="button"
                  className="v2w-panel__remove-btn"
                  onClick={handleRemoveFile}
                  disabled={isProcessing}
                  aria-label="Xóa video đã chọn"
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Recognition Threshold setting */}
            <div className="v2w-panel__settings-box">
              <div className="v2w-panel__setting-row">
                <label htmlFor="conf-slider" className="v2w-panel__setting-label">
                  <Sliders size={14} />
                  Ngưỡng độ tin cậy tối thiểu:
                </label>
                <span className="v2w-panel__setting-value">{Math.round(minConfidence * 100)}%</span>
              </div>
              <input
                id="conf-slider"
                type="range"
                min="0.10"
                max="0.80"
                step="0.05"
                value={minConfidence}
                onChange={(e) => setMinConfidence(Number(e.target.value))}
                className="v2w-panel__slider"
              />
            </div>

            {/* Submit Action */}
            <button
              type="button"
              className="v2w-panel__recognize-btn"
              onClick={handleRecognize}
              disabled={isProcessing}
            >
              {isProcessing ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Đang phân tích khung hình với VideoMAE...
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  Bắt đầu nhận diện cử chỉ
                </>
              )}
            </button>
          </div>
        )}

        {/* Guidance card */}
        <div className="v2w-panel__guidance-card">
          <h4 className="v2w-panel__guidance-title">
            <HelpCircle size={16} className="text-teal-600" />
            Hướng dẫn quay video cử chỉ VSL:
          </h4>
          <ul className="v2w-panel__guidance-list">
            <li>Quay rõ phần thân trên, toàn bộ khuôn mặt và hai bàn tay.</li>
            <li>Độ dài clip lý tưởng từ 2 đến 5 giây cho một cử chỉ hoàn chỉnh.</li>
            <li>Ánh sáng đầy đủ, tránh đứng ngược sáng hoặc hậu cảnh quá rối.</li>
            <li>Giữ camera cố định ngang tầm ngực khi thực hiện động tác.</li>
          </ul>
        </div>
      </div>

      {/* Right column: Results & Vocabulary info */}
      <div className="v2w-panel__right">
        <h3 className="v2w-panel__section-title">Kết quả nhận diện</h3>

        {/* Loading state */}
        {isProcessing && (
          <div className="v2w-panel__processing-card" role="status">
            <Loader2 size={40} className="v2w-panel__spinner animate-spin" />
            <h4 className="v2w-panel__processing-title">Đang phân tích video cử chỉ</h4>
            <p className="v2w-panel__processing-desc">
              Mô hình VideoMAE đang trích xuất 16 khung hình đại diện và đối chiếu với 100 nhãn cử
              chỉ VSL...
            </p>
          </div>
        )}

        {/* Error state */}
        {errorState && !isProcessing && (
          <div className="v2w-panel__error-card" role="alert">
            <AlertCircle size={28} className="v2w-panel__error-icon" />
            <div className="v2w-panel__error-content">
              <h4 className="v2w-panel__error-title">Nhận diện chưa thành công</h4>
              <p className="v2w-panel__error-desc">{errorState.message}</p>
            </div>
            <button
              type="button"
              className="v2w-panel__retry-btn"
              onClick={selectedFile ? handleRecognize : handleStartRecording}
            >
              <RotateCcw size={14} /> {selectedFile ? "Thử lại" : "Thử mở camera"}
            </button>
          </div>
        )}

        {/* Success result card */}
        {result && !isProcessing && (
          <div className="v2w-panel__result-card" role="region" aria-label="Kết quả nhận diện VSL">
            <div className="v2w-panel__result-badge">
              <CheckCircle2 size={16} /> Nhận diện thành công
            </div>

            <div className="v2w-panel__predicted-box">
              <span className="v2w-panel__predicted-label">Từ vựng dự đoán:</span>
              <span className="v2w-panel__predicted-word">{result.predictedLabel}</span>
              {result.confidence !== null && (
                <div className="v2w-panel__confidence-meter">
                  <span className="v2w-panel__confidence-text">
                    Độ tin cậy: <strong>{(result.confidence * 100).toFixed(1)}%</strong>
                  </span>
                  <div className="v2w-panel__confidence-bar">
                    <div
                      className="v2w-panel__confidence-fill"
                      style={{ width: `${Math.min(100, Math.round(result.confidence * 100))}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Top alternative predictions */}
            {result.topPredictions && result.topPredictions.length > 1 && (
              <div className="v2w-panel__alternatives">
                <span className="v2w-panel__alternatives-title">Các dự đoán tiếp theo:</span>
                <div className="v2w-panel__alternatives-list">
                  {result.topPredictions.slice(1, 4).map((alt, idx) => (
                    <div key={idx} className="v2w-panel__alt-item">
                      <span className="v2w-panel__alt-label">{alt.label}</span>
                      <span className="v2w-panel__alt-conf">
                        {Math.round(alt.confidence * 100)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="v2w-panel__result-footer">
              <span className="v2w-panel__model-tag">
                Mô hình: {result.modelName || "VideoMAE VSL"}
              </span>
            </div>
          </div>
        )}

        {/* Idle empty state */}
        {!selectedFile && !isProcessing && !result && !errorState && (
          <div className="v2w-panel__empty-card">
            <p>Quay một video cử chỉ VSL để bắt đầu nhận diện.</p>
          </div>
        )}

        {/* Collapsible 100 recognizable vocabulary list */}
        <div className="v2w-panel__vocab-drawer">
          <button
            type="button"
            className="v2w-panel__vocab-drawer-header"
            onClick={() => setShowVocabList(!showVocabList)}
            aria-expanded={showVocabList}
          >
            <span className="v2w-panel__vocab-drawer-title">
              Cử chỉ mô hình AI hiện nhận diện được
              {recLabels.length > 0 ? ` (${recLabels.length})` : ""}
            </span>
            {showVocabList ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>

          {showVocabList && (
            <div className="v2w-panel__vocab-drawer-content">
              {vocabLoading ? (
                <p role="status">Đang tải danh sách cử chỉ...</p>
              ) : vocabError ? (
                <div role="alert">
                  <p>{vocabError}</p>
                  <button
                    type="button"
                    className="v2w-panel__retry-btn"
                    onClick={() => {
                      setVocabError("");
                      setVocabLoading(true);
                      setVocabAttempt((attempt) => attempt + 1);
                    }}
                  >
                    Thử tải lại danh sách
                  </button>
                </div>
              ) : (
                <p className="v2w-panel__vocab-notice">
                  Mô hình hiện nhận diện {recLabels.length} cử chỉ sau:
                </p>
              )}
              <div className="v2w-panel__labels-grid">
                {recLabels.map((label, idx) => (
                  <span key={idx} className="v2w-panel__label-tag">
                    {label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
