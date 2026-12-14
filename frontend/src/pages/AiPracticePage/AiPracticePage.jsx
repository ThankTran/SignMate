import { resumableAiPracticeExam } from "../../utils/aiPracticeResume";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  Trophy,
  Play,
  Share2,
  Clock3,
  Coins,
  Hand,
  MessageCircle,
  RotateCcw,
  ShieldCheck,
  Sun,
  TriangleAlert,
  Sparkles,
  Target,
  Sprout,
  Zap,
  SkipForward,
  Download,
  Flame,
} from "lucide-react";
import { useAuth } from "../../hooks/useAuth";
import { useRewardsStore } from "../../hooks/useRewardsStore";
import { api } from "../../services/api";
import { createZoomedCameraStream, MAX_CAMERA_ZOOM, MIN_CAMERA_ZOOM } from "../../services/cameraZoom";
import CameraViewport from "../../components/AiPractice/CameraViewport";
import AiAnalyticsCard from "../../components/AiPractice/AiAnalyticsCard";
import SignSample, { signSamplePoster } from "../../components/AiPractice/SignSample";
import "./AiPracticePage.css";

const CONFETTI_COLORS = ["#178661", "#53ba94", "#e4a125", "#f4c753", "#8471c3", "#e78269"];
const SUMMARY_CONFETTI = [48, 16, 8].flatMap((count, wave) =>
  Array.from({ length: count }, (_, index) => {
    const angle = index * 2.399963 + wave * 0.8;
    const spread = 0.5 + ((index * 13) % 19) / 38;
    return {
      "--confetti-x": `${(Math.cos(angle) * spread * 45).toFixed(2)}cqw`,
      "--confetti-y": `${(Math.sin(angle) * spread * 112 - 20).toFixed(1)}px`,
      "--confetti-spin": `${(index % 2 ? 1 : -1) * (180 + (index % 7) * 43)}deg`,
      "--confetti-delay": `${wave * 155 + (index % 5) * 13}ms`,
      "--confetti-duration": `${920 + (index % 9) * 55 + wave * 70}ms`,
      "--confetti-size": `${4 + (index % 6)}px`,
      "--confetti-color": CONFETTI_COLORS[(index + wave) % CONFETTI_COLORS.length],
    };
  }),
);

const HAND_JOINTS = [
  [52, 91],
  [35, 77],
  [23, 67],
  [15, 56],
  [10, 44],
  [38, 56],
  [31, 37],
  [27, 24],
  [24, 12],
  [50, 52],
  [49, 30],
  [48, 17],
  [47, 6],
  [62, 54],
  [65, 34],
  [67, 21],
  [69, 11],
  [72, 61],
  [81, 45],
  [87, 33],
  [91, 23],
];
const HAND_PATHS = [
  [0, 1, 2, 3, 4],
  [0, 5, 6, 7, 8],
  [5, 9, 10, 11, 12],
  [9, 13, 14, 15, 16],
  [13, 17, 18, 19, 20],
  [17, 0],
];
function GoalLandmarks() {
  return (
    <svg className="practice-goal__illustration" viewBox="0 0 100 100" aria-hidden="true">
      {HAND_PATHS.map((path) => (
        <polyline
          key={path.join("-")}
          points={path.map((index) => HAND_JOINTS[index].join(",")).join(" ")}
        />
      ))}
      {HAND_JOINTS.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2.6" />
      ))}
    </svg>
  );
}

const overviewScore = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

const historyDate = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  dateStyle: "short",
  timeStyle: "short",
});

function ReplayClip({ video, label }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const source = URL.createObjectURL(video);
    setUrl(source);
    return () => URL.revokeObjectURL(source);
  }, [video]);
  return (
    <video
      className="practice-review-video"
      src={url || undefined}
      controls
      playsInline
      aria-label={`Clip của bạn: ${label}`}
    />
  );
}

// Preserve the visible state across route changes in this browser tab.
let practiceResume = null;

export default function AiPracticePage() {
  const uid = useAuth()?.user?.uid;
  const dismissedExam = useRef(null);
  const { wallet, store, gradeExam, error: storeError } = useRewardsStore();
  const remainingAttempts = wallet.free + wallet.paid;
  const exhausted = Boolean(store) && remainingAttempts === 0;
  const unavailable = !store || exhausted;
  const [overview, setOverview] = useState(null);
  const [goal, setGoal] = useState("review");
  const [exam, setExam] = useState(null);
  const [showSetup, setShowSetup] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [rewardPoints, setRewardPoints] = useState(0);
  const [clip, setClip] = useState(null);
  const [replays, setReplays] = useState({});
  const [clipUrl, setClipUrl] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [pending, setPending] = useState(false);
  const actionLock = useRef(false);
  const question = exam?.questions[exam.currentQuestion];
  const label = question?.label;
  const [phase, setPhase] = useState("idle");
  const [countdown, setCountdown] = useState(3);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const recordingStartedAt = useRef(0);
  const [stream, setStream] = useState(null);
  const [cameraZoom, setCameraZoom] = useState(1);
  const [zoomAvailable, setZoomAvailable] = useState(false);
  const [cameraDevices, setCameraDevices] = useState([]);
  const [cameraDeviceId, setCameraDeviceId] = useState("");
  const cameraDeviceIdRef = useRef("");
  const zoomRef = useRef(1);
  const cameraVideo = useRef(null);
  const sampleGuide = useRef(null);
  const summaryShare = useRef(null);
  const rewardBadge = useRef(null);
  const walletBadge = useRef(null);
  const [lastFrame, setLastFrame] = useState(null);
  const [framing, setFraming] = useState(null);
  const framingExpiry = useRef(null);
  const onFraming = useCallback((status) => {
    clearTimeout(framingExpiry.current);
    setFraming(status);
    if (!status.ready) setPhase((current) => (current === "countdown" ? "preview" : current));
    framingExpiry.current = setTimeout(() => {
      setFraming({ ready: false, message: "Đang kiểm tra lại vị trí…" });
      setPhase((current) => (current === "countdown" ? "preview" : current));
    }, 2500);
  }, []);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState("");
  const [cameraError, setCameraError] = useState(null);
  const [loading, setLoading] = useState(true);
  const media = useRef(null),
    sourceMedia = useRef(null),
    zoomSession = useRef(null),
    recorder = useRef(null),
    recording = useRef(null);
  const request = useRef(null),
    generation = useRef(0),
    busyRef = useRef(false);
  const stopCamera = () => {
    zoomSession.current?.stop();
    zoomSession.current = null;
    sourceMedia.current?.getTracks().forEach((track) => track.stop());
    sourceMedia.current = null;
    media.current = null;
  };
  const release = () => {
    clearTimeout(framingExpiry.current);
    setFraming(null);
    stopCamera();
    setStream(null);
    setZoomAvailable(false);
  };
  const returnToSetup = () => {
    generation.current++;
    request.current?.abort();
    if (recorder.current?.state === "recording") recorder.current.stop();
    release();
    busyRef.current = false;
    if (phase === "processing") setUncertain(true);
    setPhase((current) => {
      if (current === "processing") return "recorded";
      return current === "recorded" || current === "result" ? current : "idle";
    });
    setError("");
    setShowSetup(true);
  };
  const changeCameraZoom = (value) => {
    const next = Math.min(MAX_CAMERA_ZOOM, Math.max(MIN_CAMERA_ZOOM, Number(value) || 1));
    zoomRef.current = next;
    setCameraZoom(next);
  };
  const changeCameraDevice = (deviceId) => {
    if (!deviceId || deviceId === cameraDeviceIdRef.current) return;
    cameraDeviceIdRef.current = deviceId;
    setCameraDeviceId(deviceId);
    if (phase === "preview") {
      generation.current++;
      release();
      busyRef.current = false;
      void start();
    }
  };

  const loadExam = useCallback(
    async (signal) => {
      setLoading(true);
      setLoadFailed(false);
      setError("");
      try {
        const latest = await api("/api/v1/ai-practice", { signal });
        const current = resumableAiPracticeExam(latest);
        if (signal?.aborted) return;
        const saved = practiceResume?.uid === uid ? practiceResume : null;
        const activeQuestion = current?.questions[current.currentQuestion];
        const sameExam = Boolean(current && current.id === saved?.examId);
        const sameQuestion =
          sameExam && Boolean(activeQuestion && activeQuestion.id === saved.questionId);
        const resumeSetup = Boolean(
          current && !activeQuestion && current.id === saved?.dismissedId,
        );
        dismissedExam.current = resumeSetup ? current.id : null;
        if (saved) setGoal(saved.goal);
        setExam(resumeSetup ? null : current);
        if (sameExam && !resumeSetup) setReplays(saved.replays);
        if (sameQuestion && saved.clip) {
          setClip(saved.clip);
          setUncertain(saved.uncertain);
          setPhase("recorded");
        } else if (sameQuestion && saved.feedback) {
          setFeedback(saved.feedback);
          setRewardPoints(saved.rewardPoints);
          setPhase("result");
        } else {
          setPhase(activeQuestion?.result ? "result" : "idle");
        }
      } catch (error) {
        if (!signal?.aborted) {
          setLoadFailed(true);
          setError(error.message);
        }
      } finally {
        if (!signal?.aborted) setLoading(false);
      }
    },
    [uid],
  );

  useEffect(() => {
    const controller = new AbortController();
    const generationRef = generation;
    void loadExam(controller.signal);
    return () => {
      generationRef.current++;
      clearTimeout(framingExpiry.current);
      request.current?.abort();
      controller.abort();
      if (recorder.current?.state === "recording") recorder.current.stop();
      stopCamera();
    };
  }, [loadExam]);

  useEffect(() => {
    if (loading || loadFailed || !uid) return;
    practiceResume = {
      uid,
      goal,
      dismissedId: dismissedExam.current,
      examId: exam?.id,
      questionId: question?.id,
      replays,
      clip: phase === "recorded" || phase === "processing" ? clip : null,
      uncertain: uncertain || phase === "processing",
      feedback: phase === "result" ? feedback : null,
      rewardPoints,
    };
  }, [
    loading,
    loadFailed,
    uid,
    goal,
    exam,
    question,
    replays,
    phase,
    clip,
    uncertain,
    feedback,
    rewardPoints,
  ]);

  useEffect(() => {
    if (!clip) return;
    const url = URL.createObjectURL(clip.video);
    setClipUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [clip]);

  async function updateExam(path, body) {
    if (actionLock.current) return;
    actionLock.current = true;
    setPending(true);
    setError("");
    try {
      const next = await api(path, { method: "POST", body });
      dismissedExam.current = null;
      setExam(next);
      setShowSetup(false);
      setFeedback(null);
      setRewardPoints(0);
      setClip(null);
      setLastFrame(null);
      setPhase(next.questions[next.currentQuestion]?.result ? "result" : "idle");
    } catch (error) {
      setError(error.message);
    } finally {
      actionLock.current = false;
      setPending(false);
    }
  }

  const create = () => updateExam("/api/v1/ai-practice", { goal });
  async function abandonExam() {
    if (actionLock.current || !exam) return;
    actionLock.current = true;
    setPending(true);
    setError("");
    try {
      await api(`/api/v1/ai-practice/${exam.id}/abandon`, { method: "POST" });
      dismissedExam.current = exam.id;
      setExam(null);
      setFeedback(null);
      setClip(null);
      setReplays({});
      setPhase("idle");
      setShowSetup(false);
    } catch (error) {
      setError(error.message);
    } finally {
      actionLock.current = false;
      setPending(false);
    }
  }
  const retrySign = (retryQuestion) =>
    updateExam("/api/v1/ai-practice", { goal: "review", retryQuestion });
  const advance = (skip = false) =>
    updateExam(`/api/v1/ai-practice/${exam.id}/advance`, {
      questionId: question.id,
      skip: skip === true,
    });
  async function start() {
    if (busyRef.current || !label || unavailable) {
      return;
    }

    busyRef.current = true;

    const token = ++generation.current;

    setError("");
    setCameraError(null);
    setFeedback(null);
    setRewardPoints(0);
    setClip(null);
    setUncertain(false);
    setLastFrame(null);
    setPhase("starting");

    try {
      if (!window.isSecureContext) {
        throw new Error(
          "Camera cần kết nối bảo mật. Hãy mở ứng dụng bằng localhost trên máy này hoặc dùng HTTPS.",
        );
      }

      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
        throw new Error(
          "Trình duyệt chưa hỗ trợ ghi hình. Hãy dùng Chrome hoặc Edge và cho phép camera.",
        );
      }

      const videoConstraints = { width: 640, height: 480, frameRate: 25 };
      let capture;
      try {
        capture = await navigator.mediaDevices.getUserMedia({
          video: {
            ...videoConstraints,
            ...(cameraDeviceIdRef.current ? { deviceId: { exact: cameraDeviceIdRef.current } } : {}),
          },
          audio: false,
        });
      } catch (error) {
        if (error.name !== "NotFoundError" || !cameraDeviceIdRef.current) throw error;
        cameraDeviceIdRef.current = "";
        setCameraDeviceId("");
        capture = await navigator.mediaDevices.getUserMedia({ video: videoConstraints, audio: false });
      }

      if (token !== generation.current) {
        capture.getTracks().forEach((track) => track.stop());

        return;
      }

      sourceMedia.current = capture;
      const actualDeviceId = capture.getVideoTracks()[0]?.getSettings?.().deviceId;
      if (actualDeviceId) {
        cameraDeviceIdRef.current = actualDeviceId;
        setCameraDeviceId(actualDeviceId);
      }
      if (navigator.mediaDevices.enumerateDevices) {
        void navigator.mediaDevices.enumerateDevices().then((devices) => {
          if (token === generation.current) {
            setCameraDevices(devices.filter((device) => device.kind === "videoinput"));
          }
        }).catch(() => {});
      }
      let zoomed;
      try {
        zoomed = await createZoomedCameraStream(capture, zoomRef, { aspectRatio: window.matchMedia("(max-width: 768px)").matches ? 4 / 5 : undefined });
      } catch {
        zoomed = { stream: capture, supportsZoom: false, stop() {} };
      }
      if (token !== generation.current) {
        zoomed.stop();
        capture.getTracks().forEach((track) => track.stop());
        return;
      }
      zoomSession.current = zoomed;
      media.current = zoomed.stream;
      setZoomAvailable(zoomed.supportsZoom);
      setStream(zoomed.stream);

      const mimeType = ["video/webm;codecs=vp8", "video/webm", "video/mp4"].find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      const current = new MediaRecorder(zoomed.stream, {
        ...(mimeType ? { mimeType } : {}),
        videoBitsPerSecond: 1500000,
      });
      const chunks = [];

      recording.current = new Promise((resolve, reject) => {
        current.ondataavailable = (event) => {
          if (event.data.size) {
            chunks.push(event.data);
          }
        };

        current.onstop = () => resolve(new Blob(chunks, { type: current.mimeType }));
        current.onerror = () => {
          const error = new Error("Không thể lưu video. Vui lòng thử lại.");

          reject(error);

          if (token === generation.current) {
            release();
            setError(error.message);
            setPhase("idle");
            busyRef.current = false;
          }
        };
      });
      // Keep an early recorder error handled until the stop action awaits it.
      recording.current.catch(() => {});
      recorder.current = current;
      setCountdown(3);
      setPhase("preview");
    } catch (err) {
      if (token === generation.current) {
        const cameraMessages = {
          NotAllowedError:
            "Camera đang bị chặn. Mở quyền trang web cạnh thanh địa chỉ, cho phép Camera rồi thử lại.",
          NotFoundError: "Không tìm thấy camera. Hãy kiểm tra kết nối camera rồi thử lại.",
          NotReadableError:
            "Không đọc được camera. Hãy đóng ứng dụng khác đang dùng camera rồi thử lại.",
          AbortError: "Camera bị ngắt khi khởi động. Hãy kết nối lại và thử lại.",
        };
        const message = cameraMessages[err.name] || err.message;

        release();
        setError(message);
        setCameraError(cameraMessages[err.name] ? message : null);
        setPhase("idle");
        busyRef.current = false;
      }
    }
  }

  function beginCountdown() {
    if (phase !== "preview" || !framing?.ready || !media.current?.active) return;
    setCountdown(3);
    setPhase("countdown");
  }

  useEffect(() => {
    if (phase !== "countdown") {
      return;
    }
    if (!framing?.ready) {
      return;
    }

    const timer = setTimeout(() => {
      if (countdown > 1) {
        setCountdown(countdown - 1);
      } else {
        recorder.current.start(250);
        recordingStartedAt.current = performance.now();
        setRecordingSeconds(0);
        setPhase("recording");
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [phase, countdown, framing?.ready]);
  async function stop() {
    if (recorder.current?.state !== "recording") {
      return;
    }

    const token = generation.current;

    // Capture synchronously before stopping the recorder or releasing its tracks.
    // A missing frame must never prevent the recording from being graded.
    const preview = cameraVideo.current;
    let frame = null;
    if (preview?.readyState >= 2 && preview.videoWidth && preview.videoHeight) {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = preview.videoWidth;
        canvas.height = preview.videoHeight;
        const context = canvas.getContext("2d");
        if (context) {
          context.drawImage(preview, 0, 0);
          frame = canvas.toDataURL("image/jpeg", 0.9);
        }
      } catch {
        // Keep the existing placeholder if the camera frame is unavailable.
      }
    }

    setLastFrame(frame);
    setPhase("recorded");
    recorder.current.stop();
    try {
      const video = await recording.current;
      if (token === generation.current) {
        if (!video.size) throw new Error("Clip chưa có hình. Hãy quay lại câu này.");
        setClip({ video, requestId: crypto.randomUUID() });
      }
    } catch (error) {
      if (token === generation.current) {
        setError(error.message);
        setPhase("idle");
      }
    } finally {
      if (token === generation.current) {
        release();
        busyRef.current = false;
      }
    }
  }

  async function submit() {
    if (actionLock.current || !clip || (unavailable && !uncertain)) return;
    actionLock.current = true;
    const token = generation.current;
    setError("");
    setPhase("processing");
    request.current = new AbortController();
    try {
      const output = await gradeExam(exam.id, question.id, clip, request.current.signal);
      if (token === generation.current) {
        setExam(output.exam);
        setReplays((previous) => ({ ...previous, [question.id]: clip.video }));
        setFeedback(output.result);
        setRewardPoints(output.rewardPoints ?? 0);
        setClip(null);
        setUncertain(false);
        setPhase("result");
      }
    } catch (error) {
      if (token === generation.current) {
        const network = error.code === "NETWORK_ERROR" || error.status >= 500;
        setUncertain(network);
        setError(
          network
            ? "Chưa xác nhận được kết quả. Bấm Gửi chấm để thử lại cùng clip, hệ thống chỉ tính tối đa một lượt."
            : error.message,
        );
        setPhase("recorded");
      }
    } finally {
      actionLock.current = false;
    }
  }

  useEffect(() => {
    const timer = phase === "recording" ? setTimeout(stop, Math.max(0, 15000 - (performance.now() - recordingStartedAt.current))) : null;
    const ticker = phase === "recording" ? setInterval(() => {
      setRecordingSeconds(Math.min(15, Math.max(0, (performance.now() - recordingStartedAt.current) / 1000)));
    }, 100) : null;
    const hide = () => {
      if (!document.hidden || !["starting", "preview", "countdown", "recording"].includes(phase))
        return;
      generation.current++;
      if (recorder.current?.state === "recording") recorder.current.stop();
      release();
      setPhase(question?.result ? "result" : "idle");
      busyRef.current = false;
      setError("Đã dừng quay khi bạn rời màn hình. Lượt luyện của bạn chưa bị trừ.");
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearTimeout(timer);
      clearInterval(ticker);
      document.removeEventListener("visibilitychange", hide);
    };
  });
  const completed = exam && !question;
  const showOverview = !loading && !loadFailed && (!exam || showSetup);
  useEffect(() => {
    if (!showOverview) return;
    const controller = new AbortController();
    api("/api/v1/ai-practice/overview", { signal: controller.signal })
      .then(setOverview)
      .catch(() => {});
    return () => controller.abort();
  }, [showOverview]);
  const result = feedback || question?.result;
  const graded = question?.result != null;
  const scored = result?.status !== "not_scored" && Number.isFinite(result?.form?.score);
  const review = phase === "result" && result;
  const passed = scored && result.form.score >= 70;
  const needsRetake = Boolean(review && !scored);
  useEffect(() => {
    if (
      !review ||
      !passed ||
      rewardPoints <= 0 ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    const source = rewardBadge.current;
    const target = walletBadge.current;
    if (!source || !target) return;
    const first = source.getBoundingClientRect();
    const last = target.getBoundingClientRect();
    if (first.top < 0 || last.top < 0 || first.bottom > innerHeight) return;
    const coin = source.cloneNode(true);
    coin.classList.add("practice-reward-flight");
    coin.setAttribute("aria-hidden", "true");
    Object.assign(coin.style, { left: `${first.x}px`, top: `${first.y}px` });
    document.body.append(coin);
    const animation = coin.animate(
      [
        { transform: "translate(0, 0) scale(.9)", opacity: 0 },
        { transform: "translate(0, -8px) scale(1.04)", opacity: 1, offset: 0.3 },
        {
          transform: `translate(${last.x - first.x}px, ${last.y - first.y}px) scale(.6)`,
          opacity: 0,
        },
      ],
      { duration: 700, easing: "ease-out" },
    );
    animation.finished.then(
      () => coin.remove(),
      () => coin.remove(),
    );
    return () => {
      animation.cancel();
      coin.remove();
    };
  }, [review, passed, rewardPoints]);
  useEffect(() => {
    if (needsRetake && sampleGuide.current) sampleGuide.current.open = true;
  }, [needsRetake]);
  const diagnosis =
    (Array.isArray(result?.feedback) && result.feedback.find((item) => item?.message)?.message) ||
    (result?.status === "incorrect_label"
      ? "Động tác chưa khớp với đề bài."
      : "Giữ mặt và hai tay trong khung, thực hiện trọn vẹn ký hiệu.");
  const completedCount = completed
    ? exam.questions.filter((item) => item.result != null).length
    : 0;
  const busy = ["starting", "countdown", "processing"].includes(phase);
  const nextAction =
    exam?.currentQuestion === exam?.questions.length - 1 ? "Xem tổng kết" : "Câu tiếp theo";
  const controls = {
    idle: ["Mở camera", start, unavailable],
    starting: ["Đang mở camera…", null, true],
    preview: ["Bắt đầu quay", beginCountdown, !framing?.ready],
    countdown: [`Chuẩn bị… ${countdown}`, null, true],
    recording: ["Dừng quay", stop, false],
    recorded: ["Gửi chấm", submit, unavailable && !uncertain],
    processing: ["AI đang chấm…", null, true],
    result:
      graded && !needsRetake
        ? [nextAction, advance, pending]
        : ["Quay lại câu này", start, unavailable],
  };
  const [action, onAction, disabled] = controls[phase];
  const cameraControl = ["preview", "countdown", "recording"].includes(phase);
  const needsReview = completed
    ? exam.questions.filter((item) => !(item.result?.form?.score >= 70))
    : [];

  const title =
    completed && needsReview.length === 0 && exam.questions.length === 3
      ? "Bậc thầy ký hiệu"
      : completedCount > 0
        ? "Khởi đầu tự tin"
        : "Sẵn sàng luyện lại";
  const average = exam?.stats?.averageScore;
  const points = exam?.stats?.rewardPoints;

  function downloadAchievement() {
    const canvas = document.createElement("canvas");
    canvas.width = 1080;
    canvas.height = 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const gradient = ctx.createLinearGradient(0, 0, 1080, 720);
    gradient.addColorStop(0, "#ecfdf5");
    gradient.addColorStop(1, "#d1fae5");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1080, 720);
    ctx.fillStyle = "#164e3e";
    ctx.textAlign = "center";
    ctx.font = "700 32px system-ui";
    ctx.fillText("SignMate · Luyện tập với AI", 540, 130);
    ctx.font = "750 64px system-ui";
    ctx.fillText(title, 540, 268);
    ctx.font = "700 44px system-ui";
    ctx.fillText(`${completedCount} / ${exam.questions.length} câu hoàn thành`, 540, 378);
    ctx.font = "32px system-ui";
    if (average != null) ctx.fillText(`Điểm trung bình: ${Math.round(average)} / 100`, 540, 456);
    if (points > 0) ctx.fillText(`+${points} điểm thưởng`, 540, 535);
    const link = document.createElement("a");
    link.download = "signmate-thanh-tich.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  return (
    <section className="ai-practice" aria-busy={loading} aria-labelledby="ai-practice-title">
      <header className="practice-header">
        <div>
          <h1 id="ai-practice-title">Luyện tập với AI</h1>
          {!question && !completed && <p>Đề được chọn ngẫu nhiên từ các ký hiệu HandSign nhận diện được.</p>}
        </div>
        <div className="practice-wallet" aria-live="polite">
          <p className="practice-balance">
            {store ? (
              <>
                Còn <strong>{remainingAttempts}</strong> lượt luyện AI
              </>
            ) : (
              "Đang kiểm tra số lượt luyện…"
            )}
          </p>
          {store && (
            <p className="practice-wallet__points" ref={walletBadge}>
              <Coins size={16} aria-hidden="true" />
              <strong>{wallet.points.toLocaleString("vi-VN")}</strong> điểm thưởng
            </p>
          )}
          {store && remainingAttempts <= 1 && (
            <Link to="/shop" aria-label="Đổi thêm lượt bằng điểm">
              + Đổi thêm lượt
            </Link>
          )}
        </div>
      </header>
      {loading && <p role="status">Đang mở phiên luyện…</p>}
      {(error || storeError) && (
        <div className="practice-notice" role="alert">
          {error || storeError.message}
          {loadFailed && (
            <button type="button" onClick={() => void loadExam()}>
              Tải lại phiên
            </button>
          )}
        </div>
      )}
      {exhausted && (
        <section className="practice-notice">
          <div>
            <strong>Đã hết lượt luyện AI</strong>
            <p>
              Lượt miễn phí làm mới lúc 00:00 theo giờ Việt Nam.
              {question && " Tiến độ câu này đã được lưu."}
            </p>
          </div>
        </section>
      )}
      {showOverview && (
        <section className="practice-setup practice-setup--goals" aria-labelledby="practice-goal">
          <div className="practice-setup__intro">
            <h2 id="practice-goal">Bạn muốn luyện gì hôm nay?</h2>
            <p>3 câu, mỗi câu thực hiện một ký hiệu. Mỗi clip chấm thành công dùng 1 lượt.</p>
          </div>
          {exam && question && (
            <div className="practice-resume">
              <p>Đề đang làm được lưu ở câu {question.position + 1} / {exam.questions.length}. Nếu muốn chọn đề khác, hãy bỏ đề này trước; kết quả đã chấm vẫn được giữ.</p>
              <div className="practice-resume__actions">
                <button className="practice-secondary" type="button" onClick={() => setShowSetup(false)} disabled={pending}>
                  Tiếp tục đề đang làm <ArrowRight size={16} aria-hidden="true" />
                </button>
                <button className="practice-secondary" type="button" onClick={abandonExam} disabled={pending}>
                  Bỏ đề cũ để tạo đề khác
                </button>
              </div>
            </div>
          )}
          <fieldset className="practice-goals">
            <legend className="sr-only">Mục tiêu luyện tập</legend>
            {[
              [
                "review",
                "Ôn ký hiệu đã học",
                "Ưu tiên ký hiệu đã học và câu cần củng cố; vẫn có thể gặp ký hiệu mới.",
              ],
              [
                "challenge",
                "Thử thách ngẫu nhiên",
                "Chọn ngẫu nhiên từ toàn bộ danh mục ký hiệu model nhận diện được.",
              ],
              [
                "sample",
                "Bộ đề mẫu",
                "3 ký hiệu cố định: Bế mạc · Chào · Cảm ơn.",
              ],
            ].map(([value, title, description]) => (
              <label key={value} className="practice-goal">
                <input
                  type="radio"
                  name="practice-goal"
                  value={value}
                  checked={goal === value}
                  onChange={() => setGoal(value)}
                />
                <span className="practice-goal__content">
                  <span className={`practice-goal__icon is-${value}`}>
                    {value === "review" ? (
                      <BookOpen size={22} aria-hidden="true" />
                    ) : value === "sample" ? (
                      <Sparkles size={22} aria-hidden="true" />
                    ) : (
                      <Target size={22} aria-hidden="true" />
                    )}
                  </span>
                  <GoalLandmarks />
                  <strong>{title}</strong>
                  <small>{description}</small>
                  {value === "review" ? (
                    overview && (
                      <span className="practice-goal__context">
                        {overview.needsReview > 0
                          ? `Ưu tiên ${overview.needsReview} ký hiệu bạn cần củng cố.`
                          : overview.learned > 0
                            ? `Đã học ${overview.learned} ký hiệu · Sẵn sàng ôn tập`
                            : "Khám phá ký hiệu trong danh mục HandSign."}
                      </span>
                    )
                  ) : value === "sample" ? (
                    <span className="practice-goal__context">
                      Mở video mẫu của từng ký hiệu trước khi quay nếu cần.
                    </span>
                  ) : (
                    <span className="practice-goal__context">
                      Mỗi đề gồm 3 ký hiệu khác nhau; hạn chế lặp lại đề vừa làm.
                    </span>
                  )}
                  <span className="practice-goal__perks">
                    <small>
                      <Clock3 size={14} aria-hidden="true" /> Khoảng 2 phút
                    </small>
                  </span>
                </span>
                {goal === value && (
                  <Check className="practice-goal__check" aria-hidden="true" size={20} />
                )}
              </label>
            ))}
          </fieldset>
          <div className="practice-create">
            <button className="practice-primary" type="button" onClick={create} disabled={pending || Boolean(exam && question)}>
              <Sparkles size={19} aria-hidden="true" />
              {pending ? "Đang tạo đề luyện…" : "Tạo đề luyện 3 câu"}
              {!pending && <ArrowRight size={18} aria-hidden="true" />}
            </button>
            <p>
              <ShieldCheck size={16} aria-hidden="true" /> Tạo đề và mở camera đều miễn lượt.
            </p>
          </div>
        </section>
      )}
      {showOverview && (
        <dl className="practice-overview-strip" aria-label="Tóm tắt luyện tập với AI">
          <div>
            <dt>
              <Flame size={19} aria-hidden="true" /> Chuỗi luyện AI
            </dt>
            <dd>
              {overview?.streakDays > 0
                ? `${overview.streakDays} ngày liên tiếp`
                : overview
                  ? "Chưa có chuỗi"
                  : "—"}
            </dd>
          </div>
          <div>
            <dt>
              <Target size={19} aria-hidden="true" /> Điểm động tác trung bình
            </dt>
            <dd>
              {overview?.averageScore == null
                ? "Chưa có điểm"
                : `${overviewScore.format(overview.averageScore)} / 100`}
            </dd>
          </div>
          <div>
            <dt>
              <Trophy size={19} aria-hidden="true" /> Thưởng luyện AI hôm nay
            </dt>
            <dd>{store?.wallet.earned ? "Đã nhận thưởng hôm nay" : "+30 điểm Cửa hàng"}</dd>
            {store && !wallet.earned && <small>Cho clip đầu tiên được chấm hợp lệ.</small>}
          </div>
        </dl>
      )}
      {showOverview && overview && (
        <section className="practice-history" aria-labelledby="practice-history">
          <h2 id="practice-history">Lịch sử luyện gần đây</h2>
          <ul>
            {overview.recent.map((item, index) => {
              const score = Math.round(item.score);
              const passed = item.score >= 70;
              return (
                <li key={`${item.questionId}-${index}`} className="practice-history__card">
                  <div
                    className={`practice-history__score${passed ? "" : " is-review"}`}
                    style={{ "--history-score": `${score}%` }}
                    aria-label={`${score} trên 100 điểm`}
                  >
                    <strong aria-hidden="true">
                      {score}
                      <small>/100</small>
                    </strong>
                  </div>
                  <div className="practice-history__details">
                    <strong>{item.label}</strong>
                    <span className={`practice-history__status${passed ? "" : " is-review"}`}>
                      {passed ? "Đạt yêu cầu" : "Cần củng cố"}
                    </span>
                    {item.scoredAt && (
                      <time dateTime={item.scoredAt}>
                        {historyDate.format(new Date(item.scoredAt))}
                      </time>
                    )}
                  </div>
                  <button
                    type="button"
                    className="practice-secondary"
                    aria-label={`Luyện lại ${item.label}`}
                    disabled={pending}
                    onClick={() => void retrySign(item.questionId)}
                  >
                    <RotateCcw size={15} aria-hidden="true" /> Luyện lại
                  </button>
                </li>
              );
            })}
            {overview.recent.length < 3 && (
              <li className="practice-history__card practice-history__card--empty">
                <strong>
                  {overview.recent.length ? "Thêm dấu ấn luyện tập" : "Chưa có lần luyện nào"}
                </strong>
                <p>Kết quả chấm tiếp theo sẽ xuất hiện tại đây.</p>
                <button
                  type="button"
                  className="practice-secondary"
                  onClick={create}
                  disabled={pending}
                >
                  Thử ngay <ArrowRight size={16} aria-hidden="true" />
                </button>
              </li>
            )}
          </ul>
        </section>
      )}
      {question && !showSetup && (
        <div className="practice-room">
          <div className="practice-room__nav">
            <button className="practice-secondary" type="button" onClick={returnToSetup}>
              <ArrowLeft size={17} aria-hidden="true" /> Trở về
            </button>
            <span className="practice-step">Câu {question.position + 1} / {exam.questions.length}</span>
          </div>
          <aside className="practice-question" aria-labelledby="practice-question-title">
            <div
              className="practice-segments"
              role="progressbar"
              aria-label="Tiến độ đề luyện"
              aria-valuemin={0}
              aria-valuemax={exam.questions.length}
              aria-valuenow={
                exam.questions.filter((item) => item.skipped || item.result != null).length
              }
            >
              {exam.questions.map((item) => (
                <span
                  key={item.id}
                  className={
                    item.skipped
                      ? "is-skipped"
                      : item.result?.form?.score >= 70
                        ? "is-complete"
                        : item.result != null
                          ? "is-skipped"
                          : item.id === question.id
                            ? "is-current"
                            : ""
                  }
                />
              ))}
            </div>
            <blockquote className="practice-situation">
              <MessageCircle size={19} aria-hidden="true" />
              <div>
                <strong>Tình huống</strong>
                <p>{question.situation}</p>
              </div>
            </blockquote>
            <div className="practice-prompt">
              <span>Ký hiệu cần làm</span>
              <h2 id="practice-question-title">{label}</h2>
              <p>Quan sát hướng lòng bàn tay và chuyển động trong video mẫu trước khi quay.</p>
            </div>
            <details
              key={question.id}
              ref={sampleGuide}
              className={needsRetake ? "practice-sample--recommended" : undefined}
            >
              <summary
                className="practice-demo-preview"
                onClick={() => {
                  const details = sampleGuide.current;
                  if (details && !details.open) {
                    details
                      .querySelector("video")
                      ?.play()
                      .catch(() => {});
                  }
                }}
              >
                {signSamplePoster(label) && <img src={signSamplePoster(label)} alt="" />}
                <span className="practice-demo-preview__play">
                  <Play size={20} aria-hidden="true" />
                </span>
                <span>Xem gợi ý và video mẫu</span>
              </summary>
              <SignSample key={label} label={label} />
            </details>
          </aside>
          <section className="practice-stage" aria-label="Khu vực quay và chấm clip">
            {phase !== "recorded" && !review && (
              <CameraViewport
                videoRef={cameraVideo}
                lastFrame={lastFrame}
                phase={phase}
                countdown={countdown}
                currentSign={label}
                signLabel="Lượt thực hiện của bạn"
                stream={stream}
                cameraZoom={cameraZoom}
                zoomAvailable={zoomAvailable}
                onCameraZoom={changeCameraZoom}
                cameraDevices={cameraDevices}
                cameraDeviceId={cameraDeviceId}
                onCameraDeviceChange={changeCameraDevice}
                framing={framing}
                onFraming={onFraming}
                cameraError={cameraError}
                cameraOn={!!stream}
                onRetry={start}
                captureAction={
                  cameraControl && (
                    <button
                      className={`practice-primary practice-record-control ${phase === "recording" ? "is-recording" : ""}`}
                      style={{"--record-progress": `${Math.min(100, recordingSeconds / 15 * 100)}%`}}
                      type="button"
                      disabled={disabled || busy}
                      onClick={onAction}
                    >
                      {phase === "preview" && <span className="practice-record-dot" aria-hidden="true" />}
                      {phase === "recording" && <span className="practice-record-stop" aria-hidden="true" />}
                      <span>{phase === "recording" ? `Dừng quay (00:${String(Math.floor(recordingSeconds)).padStart(2,"0")} / 00:15)` : action}</span>
                    </button>
                  )
                }
                openCameraAction={
                  phase === "idle" && !cameraError ? (
                    <button
                      className="practice-primary practice-camera-cta"
                      type="button"
                      onClick={start}
                      disabled={unavailable}
                    >
                      <Camera size={20} aria-hidden="true" />
                      Mở camera
                    </button>
                  ) : null
                }
                onOpenGuide={() => {
                  if (sampleGuide.current) {
                    sampleGuide.current.open = true;
                    sampleGuide.current.querySelector("summary")?.focus();
                  }
                }}
              />
            )}
            {stream && phase === "preview" && (
              <p className="practice-camera-note">
                {zoomAvailable ? "Chụm/tách hai ngón để zoom. " : ""}Lùi xa khoảng 1m để lấy trọn hai tay.
              </p>
            )}

            {phase === "recorded" && clip && (
              <video
                className="practice-review-video"
                src={clipUrl}
                aria-label="Xem lại clip vừa quay"
                controls
                playsInline
              />
            )}
            {review && (
              <section
                className={`practice-feedback ${needsRetake ? "practice-feedback--retake" : passed ? "practice-feedback--passed" : "practice-feedback--warm"}`}
                aria-live="polite"
              >
                <div className="practice-feedback__diagnosis">
                  {needsRetake ? (
                    <div className="practice-feedback__alert">
                      <span className="practice-feedback__alert-icon" aria-hidden="true">
                        <TriangleAlert size={21} />
                      </span>
                      <div>
                        <h2>Cần quay lại</h2>
                        <p>AI chưa nhận diện đủ động tác. Hãy thử lại nhé!</p>
                      </div>
                      <span className="practice-feedback__credit">
                        <ShieldCheck
                          size={16}
                          className="practice-feedback__shield"
                          aria-hidden="true"
                        />{" "}
                        Không trừ lượt
                      </span>
                    </div>
                  ) : passed ? (
                    <div className="practice-win">
                      <span className="practice-win__icon" aria-hidden="true">
                        <Trophy size={23} />
                      </span>
                      <div>
                        <h2>Đạt yêu cầu</h2>
                        <p>
                          {result.status === "correct"
                            ? `AI đã nhận ra ký hiệu “${label}” của bạn.`
                            : `Bạn đã đạt điểm yêu cầu cho ký hiệu “${label}”.`}
                        </p>
                      </div>
                      {rewardPoints > 0 && (
                        <span className="practice-reward practice-win__reward" ref={rewardBadge}>
                          <Coins size={16} aria-hidden="true" /> +{rewardPoints} điểm thưởng
                        </span>
                      )}
                    </div>
                  ) : (
                    <h2>Cần cải thiện</h2>
                  )}
                  {passed && (
                    <div key={clipUrl} className="practice-celebration" aria-hidden="true">
                      {Array.from({ length: 8 }, (_, i) => (
                        <i key={i} style={{ "--piece": i }} />
                      ))}
                    </div>
                  )}
                  {scored && (
                    <p>
                      <strong>Điểm làm tốt.</strong>{" "}
                      {result.status === "correct"
                        ? "AI nhận ra đúng ký hiệu."
                        : "Bạn đã hoàn thành và gửi được clip."}
                    </p>
                  )}
                  {!needsRetake && (
                    <p>
                      <strong>Điều cần thử.</strong> {diagnosis}
                    </p>
                  )}
                  {passed && (
                    <aside className="practice-next-tip">
                      <strong>Gợi ý tiếp theo</strong>
                      <p>
                        Thử thực hiện lại “{label}” trong cùng tình huống. Duy trì ánh mắt và biểu
                        cảm tự nhiên để người xem dễ hiểu ngữ cảnh.
                      </p>
                    </aside>
                  )}
                  {needsRetake && (
                    <section
                      className="practice-retake-guide"
                      aria-labelledby="practice-retake-tips"
                    >
                      <h3 id="practice-retake-tips">Mẹo để AI nhận diện chuẩn xác</h3>
                      <ul className="practice-retake-tips">
                        <li>
                          <span className="practice-retake-tips__icon">
                            <Sun size={20} aria-hidden="true" />
                          </span>
                          <div>
                            <strong>Ánh sáng</strong>
                            <p>Đứng nơi đủ sáng, tránh ngược sáng sau lưng.</p>
                          </div>
                        </li>
                        <li>
                          <span className="practice-retake-tips__icon">
                            <Hand size={20} aria-hidden="true" />
                          </span>
                          <div>
                            <strong>Khung hình</strong>
                            <p>Giữ trọn khuôn mặt và hai bàn tay trong vùng nét đứt.</p>
                          </div>
                        </li>
                        <li>
                          <span className="practice-retake-tips__icon">
                            <Clock3 size={20} aria-hidden="true" />
                          </span>
                          <div>
                            <strong>Nhịp độ</strong>
                            <p>Thực hiện dứt khoát và giữ tư thế 2–3 giây.</p>
                          </div>
                        </li>
                      </ul>
                    </section>
                  )}
                  {!passed && !needsRetake && (
                    <ul className="practice-checklist">
                      <li>Đứng ở nơi đủ ánh sáng.</li>
                      <li>Giữ mặt và hai bàn tay trong khung hình.</li>
                      <li>Thực hiện trọn vẹn động tác, khoảng 2–3 giây.</li>
                    </ul>
                  )}
                </div>
                <AiAnalyticsCard result={result} phase={phase} showRadar={passed} />
              </section>
            )}
            {phase !== "idle" && !cameraControl && (
              <div
                className={`practice-actions${needsRetake ? " practice-actions--retake" : passed && review ? " practice-actions--win" : ""}`}
                aria-live="polite"
              >
                <button
                  className="practice-primary"
                  type="button"
                  disabled={disabled || busy || (phase === "recorded" && !clip)}
                  onClick={onAction}
                >
                  {needsRetake && <RotateCcw size={17} aria-hidden="true" />}
                  {action}
                  {passed && review && <ArrowRight size={17} aria-hidden="true" />}
                </button>
                {needsRetake && graded && (
                  <button
                    className="practice-secondary"
                    type="button"
                    disabled={pending}
                    onClick={advance}
                  >
                    {nextAction} <ArrowRight size={16} aria-hidden="true" />
                  </button>
                )}
                {review && !graded && (
                  <button
                    className="practice-secondary"
                    type="button"
                    disabled={pending}
                    onClick={() => advance(true)}
                  >
                    {question.position + 1 < exam.questions.length
                      ? `Bỏ qua, sang câu ${question.position + 2}`
                      : "Bỏ qua, xem tổng kết"}
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                )}
                {review && graded && !needsRetake && (
                  <div>
                    <button
                      className="practice-secondary"
                      type="button"
                      disabled={pending || unavailable}
                      onClick={start}
                    >
                      Quay lại câu này
                    </button>
                    <small>Clip mới chấm thành công dùng thêm 1 lượt.</small>
                  </div>
                )}
                {phase === "recorded" && !uncertain && (
                  <button
                    className="practice-secondary"
                    type="button"
                    onClick={start}
                    disabled={unavailable}
                  >
                    Quay lại clip
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      )}
      {completed && !showSetup && (
        <section className="practice-setup practice-summary" aria-labelledby="practice-summary">
          <div className="practice-summary__hero">
            <div className="practice-summary__ring">
              <svg viewBox="0 0 148 148" aria-hidden="true">
                <circle cx="74" cy="74" r="63" />
                {completedCount > 0 && (
                  <circle
                    className="practice-summary__ring-fill"
                    cx="74"
                    cy="74"
                    r="63"
                    pathLength="100"
                    strokeDasharray={`${(100 * completedCount) / exam.questions.length} 100`}
                  />
                )}
              </svg>
              <span>
                <strong>
                  {completedCount} / {exam.questions.length}
                </strong>
                <small>Câu hoàn thành</small>
              </span>
            </div>
            <span className="practice-summary__badge">
              {needsReview.length === 0 ? (
                <Trophy size={17} aria-hidden="true" />
              ) : (
                <Sprout size={17} aria-hidden="true" />
              )}
              {title}
            </span>
            <div className="practice-summary__burst" aria-hidden="true">
              {SUMMARY_CONFETTI.map((style, index) => (
                <i key={index} style={style} />
              ))}
            </div>
            <div className="practice-summary__confetti" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <Sparkles className="practice-summary__star is-left" size={24} />
              <Sparkles className="practice-summary__star is-right" size={23} />
              <svg className="practice-summary__ribbon" viewBox="0 0 34 24" fill="none">
                <path
                  d="M3 16c6-17 11 11 17 0S29 4 32 9"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <h2 id="practice-summary">Tổng kết phiên luyện</h2>
            {points > 0 && (
              <span className="practice-reward practice-summary__reward">
                <Coins size={18} aria-hidden="true" /> +{points} điểm Cửa hàng
              </span>
            )}
          </div>
          <dl className="practice-summary__stats">
            <div>
              <dt>Điểm trung bình</dt>
              <span className="practice-summary__stat-icon is-mint" aria-hidden="true">
                <Target size={20} />
              </span>
              <dd>
                {exam.stats?.averageScore == null
                  ? "—"
                  : `${Math.round(exam.stats.averageScore)} / 100`}
              </dd>
            </div>
            <div>
              <dt>Số lượt AI đã dùng</dt>
              <span className="practice-summary__stat-icon is-violet" aria-hidden="true">
                <Zap size={20} />
              </span>
              <dd>{exam.stats?.attemptsUsed == null ? "—" : `${exam.stats.attemptsUsed} lượt`}</dd>
              {exam.questions.some((item) => item.skipped) && (
                <small>Bỏ qua câu không trừ lượt.</small>
              )}
            </div>
            <div>
              <dt>Điểm thưởng nhận được</dt>
              <span className="practice-summary__stat-icon is-amber" aria-hidden="true">
                <Coins size={20} />
              </span>
              <dd>{exam.stats?.rewardPoints == null ? "—" : `+${exam.stats.rewardPoints} điểm`}</dd>
            </div>
          </dl>
          <aside className="practice-summary__coach">
            <Sparkles size={22} aria-hidden="true" />
            <div>
              <strong>Lời khuyên từ Gia sư AI</strong>
              <p>
                {needsReview.length
                  ? `Lần tới, hãy mở video mẫu của “${needsReview[0].label}” trước khi quay.`
                  : "Bạn đã thực hiện đúng cả đề. Hãy thử mục tiêu Thử thách ngẫu nhiên ở đề tiếp theo."}
              </p>
            </div>
          </aside>
          <ul className="practice-summary__results">
            {exam.questions.map((item) => (
              <li
                key={item.id}
                className={item.result?.form?.score >= 70 ? "is-passed" : undefined}
              >
                <div className="practice-summary__row">
                  <span className="practice-summary__question">
                    <span className="practice-summary__question-number">
                      <span className="sr-only">Câu </span>
                      {item.position + 1}
                    </span>
                    <strong>{item.label}</strong>
                  </span>
                  <span
                    className={`practice-summary__state${item.result?.form?.score >= 70 ? " is-passed" : ""}`}
                  >
                    {item.skipped ? (
                      <>
                        <SkipForward size={15} aria-hidden="true" /> Đã bỏ qua
                      </>
                    ) : item.result?.form?.score >= 70 ? (
                      <>
                        <Check size={15} aria-hidden="true" /> Đạt yêu cầu ·{" "}
                        {Math.round(item.result.form.score)}đ
                      </>
                    ) : (
                      "Cần ôn thêm"
                    )}
                  </span>
                </div>
                <div className="practice-summary__media">
                  {item.rewardPoints > 0 && (
                    <span className="practice-summary__row-reward">
                      <Coins size={14} aria-hidden="true" /> +{item.rewardPoints} điểm
                    </span>
                  )}
                  <details className="practice-summary__sample">
                    <summary>Xem mẫu</summary>
                    <SignSample label={item.label} />
                  </details>
                  {(item.skipped || !replays[item.id]) && (
                    <button
                      type="button"
                      disabled={pending}
                      className={`practice-secondary practice-summary__followup${item.result?.form?.score >= 70 ? " practice-summary__retry--quiet" : ""}`}
                      aria-label={`Luyện lại ${item.label}`}
                      onClick={() =>
                        updateExam("/api/v1/ai-practice", { goal: "retry", retryQuestion: item.id })
                      }
                    >
                      <RotateCcw size={15} aria-hidden="true" /> Luyện lại
                    </button>
                  )}
                  {replays[item.id] && (
                    <details
                      className={
                        item.skipped
                          ? "practice-summary__extra-replay"
                          : "practice-summary__followup"
                      }
                    >
                      <summary>Xem lại clip của bạn</summary>
                      <ReplayClip video={replays[item.id]} label={item.label} />
                    </details>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <div className="practice-actions practice-summary__actions">
            <button
              className="practice-primary"
              type="button"
              disabled={pending}
              onClick={() => {
                dismissedExam.current = exam.id;
                setExam(null);
                setReplays({});
              }}
            >
              <Sparkles size={17} aria-hidden="true" /> Tạo đề mới
            </button>
            <button
              className="practice-secondary practice-summary__share"
              type="button"
              onClick={() => summaryShare.current?.showModal()}
            >
              <Share2 size={16} aria-hidden="true" /> Chia sẻ thành tích
            </button>
            <Link className="practice-secondary" to="/learning-path">
              Về bài học
            </Link>
          </div>
          <dialog
            ref={summaryShare}
            className="practice-share-dialog"
            aria-labelledby="practice-share-title"
          >
            <h2 id="practice-share-title">Chia sẻ thành tích</h2>
            <div className="practice-share-dialog__preview">
              <p>SignMate · Luyện tập với AI</p>
              <strong>{title}</strong>
              <p>
                {completedCount} / {exam.questions.length} câu hoàn thành
              </p>
              {average != null && <p>Điểm trung bình {Math.round(average)} / 100</p>}
              {points > 0 && <p>+{points} điểm thưởng</p>}
            </div>
            <div className="practice-actions">
              <button className="practice-primary" type="button" onClick={downloadAchievement}>
                <Download size={17} aria-hidden="true" /> Tải ảnh
              </button>
              <form method="dialog">
                <button className="practice-secondary">Đóng</button>
              </form>
            </div>
          </dialog>
        </section>
      )}
    </section>
  );
}
