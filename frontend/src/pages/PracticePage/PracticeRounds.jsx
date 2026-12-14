import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronLeft, ChevronRight, X } from "lucide-react";
import PracticeVideo from "./PracticeVideo";

const letters = ["A", "B", "C", "D", "E"];

function statusLabel(correct, incorrect, selected) {
  if (correct)
    return (
      <span className="practice-choice__status">
        <Check size={16} aria-hidden="true" /> Đúng
      </span>
    );
  if (incorrect)
    return (
      <span className="practice-choice__status">
        <X size={16} aria-hidden="true" /> Sai
      </span>
    );
  if (selected) return <span className="practice-choice__status">Đã chọn</span>;
  return null;
}

export function AnswerFeedback({ feedback, matching }) {
  if (!feedback) return null;
  const Icon = feedback.correct ? Check : X;
  const title = feedback.correct
    ? "Chính xác!"
    : matching
      ? "Chưa chính xác, hãy thử lại."
      : "Chưa chính xác.";
  return (
    <div
      className={`practice-feedback practice-feedback--${feedback.correct ? "correct" : "wrong"}`}
      role="status"
    >
      <Icon size={22} aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        {feedback.explanation && <p>{feedback.explanation}</p>}
      </div>
    </div>
  );
}

function MatchVideo({
  id,
  videoUrl,
  index,
  matched,
  selected,
  wrong,
  disabled,
  term,
  onSelect,
  onAnswer,
}) {
  const gesture = useRef(null);
  const cleanup = useRef(null);
  const [dragPoint, setDragPoint] = useState(null);
  useEffect(
    () => () => {
      cleanup.current?.();
      gesture.current?.target?.classList.remove("is-drop-target");
    },
    [],
  );
  function begin(event) {
    cleanup.current?.();
    gesture.current = null;
    if (disabled || matched || !event.isPrimary || event.button !== 0) return;
    const start = {
      x: event.clientX,
      y: event.clientY,
      pointerId: event.pointerId,
      moved: false,
      scope: event.currentTarget.closest(".practice-matching"),
    };
    gesture.current = start;
    function move(event) {
      if (event.pointerId !== start.pointerId) return;
      if (!start.moved && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8)
        start.moved = true;
      if (!start.moved) return;
      event.preventDefault();
      setDragPoint({ x: event.clientX, y: event.clientY });
      const target = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest("[data-match-option]");
      start.target?.classList.remove("is-drop-target");
      start.target = target && start.scope?.contains(target) && !target.disabled ? target : null;
      start.target?.classList.add("is-drop-target");
    }
    function finish(event) {
      if (event.pointerId !== start.pointerId) return;
      cleanup.current?.();
      start.target?.classList.remove("is-drop-target");
      setDragPoint(null);
      if (event.type !== "pointercancel" && start.moved && start.target)
        onAnswer(id, start.target.dataset.matchOption);
    }
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
    cleanup.current = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
    };
  }
  return (
    <div
      className="practice-match-card"
      data-correct={matched}
      data-wrong={!!wrong && !matched}
      data-selected={selected}
    >
      <div
        className="practice-match-drag"
        data-drag-disabled={disabled || matched}
        onDragStartCapture={(event) => event.preventDefault()}
        onPointerDown={begin}
        onClickCapture={(event) => {
          if (gesture.current?.moved) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <PracticeVideo url={videoUrl} label={`Video ${index + 1}`} />
      </div>
      <button
        type="button"
        className="practice-choice practice-match-select"
        aria-pressed={selected}
        disabled={disabled || matched}
        onClick={() => onSelect(selected ? null : id)}
      >
        <span>{matched ? term : `Video ${index + 1}`}</span>
        {statusLabel(matched, wrong, selected)}
      </button>
      {dragPoint &&
        createPortal(
          <div className="practice-drag-preview" style={{ left: dragPoint.x, top: dragPoint.y }}>
            Video {index + 1}
          </div>,
          document.body,
        )}
    </div>
  );
}

export function MatchingRound({ round, selected, onSelect, onAnswer, feedback, disabled }) {
  const [videos, terms] = [
    new Map(round.matches.map(({ questionId, optionId }) => [questionId, optionId])),
    new Set(round.matches.map(({ optionId }) => optionId)),
  ];
  const termText = new Map(round.options.map(({ id, term }) => [id, term]));
  return (
    <div className="practice-matching" data-practice-media>
      <section>
        <h3>Video ký hiệu</h3>
        {round.items.map(({ id, videoUrl }, index) => {
          const matched = videos.has(id);
          const wrong = feedback && !feedback.correct && feedback.questionId === id;
          return (
            <MatchVideo
              key={id}
              id={id}
              videoUrl={videoUrl}
              index={index}
              matched={matched}
              selected={selected === id}
              wrong={wrong}
              disabled={disabled}
              term={termText.get(videos.get(id))}
              onSelect={onSelect}
              onAnswer={onAnswer}
            />
          );
        })}
      </section>
      <section>
        <h3>Từ vựng</h3>
        {round.options.map(({ id, term }) => {
          const matched = terms.has(id);
          const wrong = feedback && !feedback.correct && feedback.optionId === id;
          return (
            <button
              className="practice-choice practice-match-term"
              key={id}
              disabled={disabled || matched}
              data-match-option={id}
              data-correct={matched}
              data-wrong={!!wrong && !matched}
              onClick={() => {
                if (selected) onAnswer(selected, id);
              }}
            >
              <span>{term}</span>
              {statusLabel(matched, wrong, false)}
            </button>
          );
        })}
      </section>
    </div>
  );
}

export function QuizRound({ round, selected, onSelect, feedback, disabled }) {
  const [active, setActive] = useState(0);
  const swipe = useRef(null);
  const [item] = round.items;
  const videoOptions = round.options.filter((option) => option.videoUrl);
  const viewed = videoOptions[active % (videoOptions.length || 1)];
  const viewedIndex = round.options.findIndex((option) => option.id === viewed?.id);
  const revealed = new Map(feedback?.revealedOptions?.map(({ id, term }) => [id, term]) ?? []);
  const move = (direction) =>
    setActive((index) => (index + direction + videoOptions.length) % videoOptions.length);
  function choose(id) {
    onSelect(id);
    const index = videoOptions.findIndex((option) => option.id === id);
    if (index >= 0) setActive(index);
  }
  return (
    <div className="practice-quiz" data-practice-media>
      {item.videoUrl && (
        <div className="practice-quiz__prompt-video">
          <PracticeVideo url={item.videoUrl} label="Video câu hỏi" />
        </div>
      )}
      {!!videoOptions.length && (
        <section className="practice-answer-viewer" aria-label="Xem video đáp án">
          <div className="practice-answer-viewer__nav">
            <button
              type="button"
              className="practice-button practice-icon-button"
              disabled={videoOptions.length < 2}
              aria-label="Video đáp án trước"
              onClick={() => move(-1)}
            >
              <ChevronLeft size={20} />
            </button>
            <span role="status" aria-live="polite">
              Video {letters[viewedIndex]} · {active + 1}/{videoOptions.length}
            </span>
            <button
              type="button"
              className="practice-button practice-icon-button"
              disabled={videoOptions.length < 2}
              aria-label="Video đáp án tiếp theo"
              onClick={() => move(1)}
            >
              <ChevronRight size={20} />
            </button>
          </div>
          <div
            className="practice-answer-viewer__video"
            onTouchStart={(event) => {
              const t = event.touches[0];
              swipe.current = event.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
            }}
            onTouchMove={(event) => {
              if (event.touches.length !== 1) swipe.current = null;
            }}
            onTouchCancel={() => {
              swipe.current = null;
            }}
            onTouchEnd={(event) => {
              const start = swipe.current;
              swipe.current = null;
              if (!start) return;
              const t = event.changedTouches[0];
              const dx = t.clientX - start.x;
              if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(t.clientY - start.y)) {
                event.preventDefault();
                move(dx < 0 ? 1 : -1);
              }
            }}
          >
            <PracticeVideo
              key={viewed.id}
              url={viewed.videoUrl}
              label={`Video đáp án ${letters[viewedIndex]}`}
            />
          </div>
          <p>Vuốt để xem video khác · Chạm video để phóng to.</p>
        </section>
      )}
      <fieldset className="practice-answer-fieldset">
        <legend>Chọn một đáp án</legend>
        <div className="practice-options" role="radiogroup" aria-label="Đáp án">
          {round.options.map(({ id, term }, index) => {
            const correct = feedback?.correctOptionId === id;
            const wrong = !!feedback && !feedback.correct && feedback.optionId === id;
            return (
              <button
                type="button"
                className="practice-choice practice-answer-radio"
                role="radio"
                aria-checked={selected === id}
                key={id}
                disabled={disabled}
                tabIndex={selected === id || (!selected && index === 0) ? 0 : -1}
                data-correct={correct}
                data-wrong={wrong}
                data-selected={selected === id}
                onClick={() => choose(id)}
                onKeyDown={(event) => {
                  const direction = ["ArrowRight", "ArrowDown"].includes(event.key)
                    ? 1
                    : ["ArrowLeft", "ArrowUp"].includes(event.key)
                      ? -1
                      : 0;
                  if (!direction || disabled) return;
                  event.preventDefault();
                  const next = (index + direction + round.options.length) % round.options.length;
                  choose(round.options[next].id);
                  const radios =
                    event.currentTarget.parentElement.querySelectorAll('[role="radio"]');
                  radios[next]?.focus();
                }}
              >
                <span className="practice-answer-letter">{letters[index]}</span>
                <span className="practice-answer-label">
                  {term ?? revealed.get(id) ?? `Video ${letters[index]}`}
                </span>
                {statusLabel(correct, wrong, selected === id)}
                <span className="practice-answer-mark" aria-hidden="true">
                  {selected === id && <Check size={14} />}
                </span>
              </button>
            );
          })}
        </div>
      </fieldset>
      {!feedback && (
        <p className="practice-answer-hint" role="status">
          {selected
            ? `Đã chọn ${letters[round.options.findIndex((option) => option.id === selected)]}. Bấm Kiểm tra đáp án khi sẵn sàng.`
            : "Xem kỹ rồi chọn một đáp án bên trên."}
        </p>
      )}
    </div>
  );
}
