import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Heart,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
  Trophy,
} from "lucide-react";
import { useProgress } from "../../hooks/useProgress";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { lessons as fallbackLessons } from "../../mockdata/progress/lessons";
import { getPostLessonPractice } from "../../data/postLessonPractice";
import { completePostLessonPractice } from "../../services/lessonApi";
import { theoryVideoApi } from "../../services/theoryVideoApi";
import OutOfHeartsModal from "../../components/LessonPage/OutOfHeartsModal";
import {
  MatchPairsExercise,
  OrderSentenceExercise,
  ReverseVideoFillBlankExercise,
  SignMathExercise,
  VideoFillBlankExercise,
  VisualHint,
} from "../../components/PostLessonPractice/PostLessonExercises";
import "./PostLessonPracticePage.css";

const preloadedVideoUrls = new Set();

function extractExerciseVideoLabels(exercise) {
  if (!exercise) return [];
  const labels = new Set();
  const add = (item) => {
    if (item?.videoLabel && !item?.videoUrl) {
      labels.add(item.videoLabel);
    }
  };
  if (exercise.media) add(exercise.media);
  if (Array.isArray(exercise.expression)) {
    exercise.expression.forEach((p) => {
      if (p?.kind === "sign") add(p);
    });
  }
  if (Array.isArray(exercise.options)) exercise.options.forEach(add);
  if (Array.isArray(exercise.pairs)) {
    exercise.pairs.forEach((p) => add(p?.left));
  }
  if (Array.isArray(exercise.tokens)) exercise.tokens.forEach(add);
  return [...labels];
}

function preloadVideoElement(url) {
  if (!url || preloadedVideoUrls.has(url)) return Promise.resolve();
  return new Promise((resolve) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.playsInline = true;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.removeEventListener("loadeddata", finish);
      video.removeEventListener("canplay", finish);
      video.removeEventListener("error", finish);
      preloadedVideoUrls.add(url);
      resolve();
    };
    const timer = setTimeout(finish, 6000);
    video.addEventListener("loadeddata", finish);
    video.addEventListener("canplay", finish);
    video.addEventListener("error", finish);
    video.src = url;
    video.load();
  });
}

async function preloadExerciseVideos(exercise) {
  const labels = extractExerciseVideoLabels(exercise);
  if (labels.length === 0) return;
  await Promise.allSettled(
    labels.map(async (label) => {
      const segment = await theoryVideoApi.load(label);
      if (segment?.videoUrl) {
        await preloadVideoElement(segment.videoUrl);
      }
    }),
  );
}

export default function PostLessonPracticePage({ embeddedLesson = null }) {
  const { lessonId } = useParams();
  const navigate = useNavigate();
  const { lessons, stats, source, recordLesson } = useProgress();
  const user = useCurrentUser();
  const maxHearts = stats?.maxHearts ?? 5;

  const lesson = useMemo(() => {
    if (embeddedLesson) return embeddedLesson;
    const idNum = Number(lessonId);
    return (
      lessons?.find((l) => l.id === idNum) ||
      fallbackLessons.find((l) => l.id === idNum) || {
        id: idNum || 1,
        title: `Bài học ${lessonId}`,
      }
    );
  }, [embeddedLesson, lessons, lessonId]);

  const [attempt, setAttempt] = useState(0);
  const suite = useMemo(
    () => getPostLessonPractice(lesson, user?.name),
    [lesson, user?.name, attempt],
  );
  const total = suite.exercises.length;

  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState(null);
  const [status, setStatus] = useState(null); // null | "correct" | "wrong"
  const [mistakes, setMistakes] = useState(0);
  const [hearts, setHearts] = useState(() => stats?.hearts ?? maxHearts);
  const [nextHeartAt, setNextHeartAt] = useState(() => stats?.nextHeartAt ?? null);
  const [finished, setFinished] = useState(false);
  const AUTO_NEXT_SECONDS = 15;
  const [countdown, setCountdown] = useState(AUTO_NEXT_SECONDS);

  const exercise = suite.exercises[index];
  const isLast = index === total - 1;
  const pct = Math.round(((index + (status === "correct" ? 1 : 0)) / total) * 100);
  const exerciseKey = `${attempt}:${exercise?.id || index}`;
  const [readyKey, setReadyKey] = useState(null);
  const isExerciseReady =
    readyKey === exerciseKey || extractExerciseVideoLabels(exercise).length === 0;

  useEffect(() => {
    let cancelled = false;
    const labels = extractExerciseVideoLabels(exercise);
    if (labels.length === 0) return undefined;

    preloadExerciseVideos(exercise).then(() => {
      if (!cancelled) setReadyKey(exerciseKey);
    });

    return () => {
      cancelled = true;
    };
  }, [exercise, exerciseKey]);

  useEffect(() => {
    if (!isExerciseReady || finished) return undefined;
    let cancelled = false;
    (async () => {
      for (let i = index + 1; i < suite.exercises.length; i += 1) {
        if (cancelled) break;
        await preloadExerciseVideos(suite.exercises[i]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isExerciseReady, finished, index, suite.exercises]);

  function loseHeart() {
    setHearts((prev) => {
      const next = Math.max(0, prev - 1);
      if (next === 0) {
        setNextHeartAt((cur) => cur || Date.now() + 15 * 60 * 1000);
      }
      return next;
    });
  }

  function canCheck() {
    if (status === "correct" || hearts <= 0) return false;
    if (exercise.type === "order_sentence") {
      return Array.isArray(answer) && answer.length === exercise.tokens.length;
    }
    if (exercise.type === "match_pairs") {
      return false;
    }
    return answer != null;
  }

  function handleCheck() {
    if (!canCheck()) return;

    const isCorrect =
      exercise.type === "order_sentence"
        ? Array.isArray(answer) &&
          answer.length === exercise.correctOrder.length &&
          answer.every((id, idx) => id === exercise.correctOrder[idx])
        : answer === exercise.correctOptionId;

    if (isCorrect) {
      setCountdown(AUTO_NEXT_SECONDS);
      setStatus("correct");
    } else {
      setStatus("wrong");
      setMistakes((m) => m + 1);
      loseHeart();
    }
  }

  function handleRetryQuestion() {
    setStatus(null);
    if (exercise.type !== "order_sentence") {
      setAnswer(null);
    }
  }

  const handleNext = useCallback(async () => {
    if (isLast) {
      setFinished(true);
      const score = Math.max(70, Math.round((total / (total + mistakes)) * 100));
      if (source === "server") {
        try {
          await completePostLessonPractice(lesson.id, { score });
        } catch {
          // Keep completion summary visible even if progress sync fails
        }
      }
      recordLesson?.(lesson.id, { score, passed: true, xp: 20 });
      return;
    }
    setIndex((i) => i + 1);
    setAnswer(null);
    setStatus(null);
  }, [isLast, total, mistakes, source, lesson.id, recordLesson]);

  useEffect(() => {
    if (status !== "correct") return undefined;
    const intervalId = setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    const timeoutId = setTimeout(() => {
      handleNext();
    }, AUTO_NEXT_SECONDS * 1000);
    return () => {
      clearInterval(intervalId);
      clearTimeout(timeoutId);
    };
  }, [status, index, handleNext]);

  function handleRestartAll() {
    setIndex(0);
    setAnswer(null);
    setStatus(null);
    setMistakes(0);
    setHearts(maxHearts);
    setNextHeartAt(null);
    setFinished(false);
    setAttempt((a) => a + 1);
  }

  if (finished) {
    return (
      <div className="plp-page">
        <div className="plp-summary">
          <span className="plp-summary__icon" aria-hidden="true">
            <Trophy size={44} strokeWidth={1.7} />
          </span>
          <span className="plp-badge">{suite.badge} · HOÀN THÀNH</span>
          <h1 className="text-h1">Tuyệt vời! Bạn đã xong bài luyện tập</h1>
          <p className="plp-summary__sub">
            {suite.title} · {lesson.title}
          </p>

          <div className="plp-summary__stats">
            <div className="plp-summary__stat">
              <strong>
                {total}/{total}
              </strong>
              <span>Câu hoàn thành</span>
            </div>
            <div className="plp-summary__stat">
              <strong>{mistakes}</strong>
              <span>Lần thử lại</span>
            </div>
            <div className="plp-summary__stat">
              <strong>
                {hearts}/{maxHearts}
              </strong>
              <span>Tim còn lại</span>
            </div>
          </div>

          <div className="plp-summary__actions">
            <button type="button" className="plp-btn plp-btn--outline" onClick={handleRestartAll}>
              <RotateCcw size={17} />
              Luyện tập lại
            </button>
            <button
              type="button"
              className="plp-btn plp-btn--primary"
              onClick={() => navigate("/learning-path")}
            >
              Về lộ trình học
              <ArrowRight size={17} />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="plp-page">
      {/* Top Bar */}
      <header className="plp-header">
        <div className="plp-header__top">
          <Link to="/learning-path" className="plp-back">
            <ArrowLeft size={18} />
            <span>Lộ trình</span>
          </Link>

          <div className="plp-header__right">
            <div className="plp-hearts" aria-label={`Còn ${hearts} trên ${maxHearts} tim`}>
              {Array.from({ length: maxHearts }).map((_, i) => (
                <Heart
                  key={i}
                  size={17}
                  className={i < hearts ? "plp-heart--alive" : "plp-heart--lost"}
                  fill={i < hearts ? "#ef4444" : "none"}
                  strokeWidth={2}
                />
              ))}
            </div>

            <div className="plp-progress-wrap" aria-label={`Câu ${index + 1} trên ${total}`}>
              <span className="plp-progress-label">
                Câu {index + 1}/{total}
              </span>
              <div className="plp-progress-track">
                <div className="plp-progress-fill" style={{ width: `${pct}%` }} />
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Exercise Card */}
      <main className="plp-card">
        {!isExerciseReady ? (
          <div className="plp-preload" role="status" aria-live="polite">
            <Loader2 size={32} className="plp-preload__spinner" />
            <p className="plp-preload__text">Đang chuẩn bị video ký hiệu cho câu hỏi...</p>
          </div>
        ) : (
          <>
            <div className="plp-card__head">
              <span className="plp-type-pill">
                <Sparkles size={13} />
                {exercise.category}
              </span>
              <h2 className="plp-prompt text-h2">{exercise.prompt}</h2>
            </div>

            {exercise.type === "sign_math_choice" && (
              <SignMathExercise
                exercise={exercise}
                value={answer}
                status={status}
                onChange={(val) => {
                  setAnswer(val);
                  if (status === "wrong") setStatus(null);
                }}
              />
            )}

            {exercise.type === "video_fill_blank" && (
              <VideoFillBlankExercise
                exercise={exercise}
                value={answer}
                status={status}
                onChange={(val) => {
                  setAnswer(val);
                  if (status === "wrong") setStatus(null);
                }}
              />
            )}

            {exercise.type === "reverse_video_fill_blank" && (
              <ReverseVideoFillBlankExercise
                exercise={exercise}
                value={answer}
                status={status}
                onChange={(val) => {
                  setAnswer(val);
                  if (status === "wrong") setStatus(null);
                }}
              />
            )}

            {exercise.type === "match_pairs" && (
              <MatchPairsExercise
                key={exercise.id}
                exercise={exercise}
                onComplete={() => {
                  setCountdown(AUTO_NEXT_SECONDS);
                  setStatus("correct");
                }}
                onMistake={() => {
                  setStatus("wrong");
                  setMistakes((m) => m + 1);
                  loseHeart();
                }}
              />
            )}

            {exercise.type === "order_sentence" && (
              <OrderSentenceExercise
                key={exercise.id}
                exercise={exercise}
                value={Array.isArray(answer) ? answer : []}
                status={status}
                onChange={(val) => {
                  setAnswer(val);
                  if (status === "wrong") setStatus(null);
                }}
              />
            )}

            {/* Feedback Banner */}
            {status === "correct" && (
              <div className="plp-feedback plp-feedback--correct" role="status">
                <CheckCircle2 size={22} />
                <div>
                  <strong>Chính xác!</strong>
                  <p>
                    {isLast
                      ? `Tự động hoàn thành bài luyện tập sau ${countdown}s...`
                      : `Tự động chuyển sang câu tiếp theo sau ${countdown}s...`}
                  </p>
                </div>
              </div>
            )}

            {status === "wrong" && (
              <div className="plp-feedback plp-feedback--wrong" role="status">
                <Lightbulb size={22} />
                <div className="plp-feedback__body">
                  <strong>Chưa đúng — hãy thử lại ngay nhé!</strong>
                  {exercise.hint && <p>{exercise.hint}</p>}
                  {exercise.visualHint && <VisualHint visualHint={exercise.visualHint} />}
                </div>
              </div>
            )}

            {/* Footer Actions */}
            <footer className="plp-actions">
              {status === "wrong" && exercise.type !== "match_pairs" && (
                <button
                  type="button"
                  className="plp-btn plp-btn--outline"
                  onClick={handleRetryQuestion}
                >
                  <RotateCcw size={16} />
                  Làm lại câu này
                </button>
              )}

              {status !== "correct" && exercise.type !== "match_pairs" && (
                <button
                  type="button"
                  className="plp-btn plp-btn--primary"
                  disabled={!canCheck()}
                  onClick={handleCheck}
                >
                  Kiểm tra đáp án
                </button>
              )}
            </footer>
          </>
        )}
      </main>
      {hearts <= 0 && !finished && <OutOfHeartsModal nextHeartAt={nextHeartAt} />}
    </div>
  );
}
