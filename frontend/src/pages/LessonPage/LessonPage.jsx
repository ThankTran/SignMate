import TheoryPreview from "./TheoryPreview";
import PostLessonPracticePage from "./PostLessonPracticePage";
import { useTheoryPreview } from "../../hooks/useTheoryPreview";
import { uuid } from "../../utils/uuid";
import { useProgress } from "../../hooks/useProgress";
import { useToast } from "../../hooks/useToast";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Hand } from "lucide-react";
import { signIcons as ICONS } from "../../utils/signIcons";
import { useBeforeUnload } from "../../hooks/useBeforeUnload";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import "./LessonPage.css";
import LessonTopNav from "../../components/LessonPage/LessonTopNav";
import MediaView from "../../components/LessonPage/MediaView";
import QuizSection from "../../components/LessonPage/QuizSection";
import LessonFooter from "../../components/LessonPage/LessonFooter";
import LessonResultModal from "../../components/LessonPage/LessonResultModal";
import OutOfHeartsModal from "../../components/LessonPage/OutOfHeartsModal";
import ApiState from "../../components/ApiState";
import { useApiResource } from "../../hooks/useApiResource";
import { learningApi } from "../../services/api";
import { checkLessonAnswer, finishLesson } from "../../services/lessonApi";
import LearningAccessGuard from "../../components/LearningAccessGuard";

const AUTO_ADVANCE_SECONDS = 15;

export function LessonSession({
  lesson,
  checkAnswer = checkLessonAnswer,
  finishAttempt = finishLesson,
}) {
  const isMobile = useMediaQuery("(max-width:768px)");
  const { recordLesson, retry } = useProgress();
  const toast = useToast();
  const navigate = useNavigate();
  const [sessionId, setSessionId] = useState(() => uuid());
  const [selected, setSelected] = useState(null);
  const [result, setResult] = useState(null);
  const [checking, setChecking] = useState(false);
  const [hearts, setHearts] = useState(lesson.hearts ?? lesson.maxHearts);
  const [nextHeartAt, setNextHeartAt] = useState(lesson.nextHeartAt);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState(null);
  const [autoAdvanceLeft, setAutoAdvanceLeft] = useState(null);

  useBeforeUnload(!summary);

  const busy = useRef(false);
  const advanceRef = useRef(null);
  const [questions] = useState(() =>
    lesson.questions.map((q) => {
      const options = [...q.options];

      for (let i = options.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));

        [options[i], options[j]] = [options[j], options[i]];
      }

      return { ...q, options };
    }),
  );
  const raw = questions[questionIndex];
  const question = {
    ...raw,
    icon: ICONS[raw.options[0]?.icon] || Hand,
    question: raw.prompt || "Ký hiệu trong video có nghĩa là gì?",
    correctAnswer: result?.correctOptionId,
    options: raw.options.map((option) => ({ ...option, icon: ICONS[option.icon] || Hand })),
  };
  const isLast = questionIndex === lesson.questions.length - 1;

  async function handleCheck(optionId = selected) {
    if (!optionId || result || busy.current) {
      return;
    }

    busy.current = true;
    setChecking(true);
    setError(null);

    try {
      const answer = await checkAnswer({
        lessonId: lesson.id,
        questionId: raw.id,
        selectedOptionId: optionId,
        userSessionId: sessionId,
      });

      setResult(answer);
      setHearts(answer.hearts);
      setNextHeartAt(answer.nextHeartAt);

      if (answer.eventType === "signs") {
        retry?.();
        toast?.({ type: "success", message: "Bạn đã trả lời đúng 5 câu liên tiếp!" });
      }

      if (isLast && answer.hearts <= 0) {
        await finishCurrentAttempt();
      }
    } catch (err) {
      setError(err);

      if (err.code === "NO_HEARTS") {
        setHearts(0);
        setNextHeartAt(err.details?.nextHeartAt);
      }
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }

  async function finishCurrentAttempt() {
    const completed = await finishAttempt({ lessonId: lesson.id, userSessionId: sessionId });

    setSummary(completed);
    recordLesson(lesson.id, { ...completed, sessionId });
  }

  async function complete() {
    if (busy.current) {
      return;
    }

    busy.current = true;
    setChecking(true);
    setError(null);

    try {
      await finishCurrentAttempt();
    } catch (err) {
      setError(err);
    } finally {
      busy.current = false;
      setChecking(false);
    }
  }

  function advance() {
    if (!result || busy.current) {
      return;
    }

    if (isLast) {
      complete();

      return;
    }

    setQuestionIndex((i) => i + 1);
    setSelected(null);
    setResult(null);
    setAutoAdvanceLeft(null);
    setError(null);
  }

  advanceRef.current = advance;
  const autoAdvanceActive = isMobile && Boolean(result) && !summary && hearts > 0;

  useEffect(() => {
    if (!autoAdvanceActive) {
      return;
    }

    const deadline = Date.now() + AUTO_ADVANCE_SECONDS * 1000;

    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setAutoAdvanceLeft(remaining);

      if (remaining <= 0) {
        clearInterval(timer);
        advanceRef.current?.();
      }
    }, 250);

    return () => clearInterval(timer);
  }, [autoAdvanceActive]);

  function retake() {
    if (busy.current) {
      return;
    }

    setSessionId(uuid());
    setSelected(null);
    setResult(null);
    setQuestionIndex(0);
    setSummary(null);
    setError(null);
  }

  useEffect(() => {
    const keydown = (event) => {
      if (
        summary ||
        (hearts <= 0 && !(isLast && result)) ||
        checking ||
        document.querySelector('[role="dialog"]') ||
        /INPUT|TEXTAREA|SELECT/.test(event.target.tagName)
      ) {
        return;
      }

      const index = "abcd".indexOf(event.key.toLowerCase());

      if (index >= 0 && !result && question.options[index]) {
        event.preventDefault();
        setSelected(question.options[index].id);
      }

      if (event.key === "Enter" && !event.target.closest("a,.vp-frame,.lesson-topnav")) {
        event.preventDefault();

        if (result) {
          advance();
        } else {
          handleCheck();
        }
      }
    };

    document.addEventListener("keydown", keydown);

    return () => document.removeEventListener("keydown", keydown);
  });

  if (error?.status === 403) {
    return (
      <LearningAccessGuard error={error}>
        <ApiState error={error} />
      </LearningAccessGuard>
    );
  }

  return (
    <div className="lesson">
      <LessonTopNav
        title={lesson.title}
        completed={questionIndex + (result ? 1 : 0)}
        hearts={hearts}
        maxHearts={lesson.maxHearts}
        currentQuestion={questionIndex + 1}
        totalQuestions={lesson.questions.length}
      />
      {error && (
        <p role="alert">
          {error.message}{" "}
          <button
            type="button"
            disabled={checking}
            onClick={result && isLast ? complete : () => handleCheck()}
          >
            Thử lại
          </button>
        </p>
      )}
      <div className="lesson__body">
        <MediaView question={question} />
        <QuizSection
          question={question}
          selected={selected}
          result={result}
          onSelect={(id) => {
            if (!result && !checking && !busy.current) {
              setSelected(id);
              if (isMobile) {
                handleCheck(id);
              }
            }
          }}
        />
      </div>
      <LessonFooter
        lessonTitle={lesson.title}
        selected={selected}
        result={result}
        checking={checking}
        isMobile={isMobile}
        autoAdvanceLeft={autoAdvanceActive ? (autoAdvanceLeft ?? AUTO_ADVANCE_SECONDS) : null}
        questionIndex={questionIndex + 1}
        totalQuestions={lesson.questions.length}
        remainingQuestions={lesson.questions.length - questionIndex - 1}
        isLast={isLast}
        correctAnswerName={question.options.find((o) => o.id === result?.correctOptionId)?.title}
        firstTimeCorrect={result?.correct === true}
        onCheck={handleCheck}
        onAdvance={advance}
      />
      {summary && (
        <LessonResultModal
          lessonId={lesson.id}
          summary={summary}
          onClose={() => navigate("/learning-path")}
          onRetake={retake}
          onNext={() => navigate("/learning-path")}
        />
      )}
      {hearts <= 0 && !(isLast && result) && !summary && (
        <OutOfHeartsModal nextHeartAt={nextHeartAt} />
      )}
    </div>
  );
}

export default function LessonPage() {
  const { lessonId } = useParams();
  const [search] = useSearchParams();
  const { chapters } = useProgress();
  const previouslyCompleted = chapters?.some((chapter) =>
    chapter.lessons.some(
      (lesson) => String(lesson.id) === lessonId && lesson.status === "completed",
    ),
  );
  const { isDone } = useTheoryPreview();
  const practice = search.get("step") === "practice";
  const load = useCallback(
    () => (practice ? learningApi.lesson(lessonId) : learningApi.theory(lessonId)),
    [lessonId, practice],
  );
  const { data, error } = useApiResource(load);

  if (!data || String(data.id) !== lessonId) {
    return (
      <LearningAccessGuard error={error}>
        <ApiState error={error} />
      </LearningAccessGuard>
    );
  }

  if (search.get("step") !== "practice" || (!isDone(lessonId) && !previouslyCompleted)) {
    return <TheoryPreview key={lessonId} lesson={data} />;
  }

  return <PostLessonPracticePage key={lessonId} embeddedLesson={data} />;
}
