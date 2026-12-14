import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Hand, Play, RotateCcw } from "lucide-react";
import SignMediaChip from "./SignMediaChip";

function shuffleArray(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function VideoAnswerCarousel({ items, onSelect, disabled = false, selectedId }) {
  const [activeId, setActiveId] = useState(null);
  const touchStart = useRef(null);
  const index = Math.max(
    0,
    items.findIndex((item) => item.id === activeId),
  );
  const active = items[index];
  if (!active) return null;

  function move(direction) {
    setActiveId(items[(index + direction + items.length) % items.length].id);
  }

  return (
    <section
      className="plp-video-carousel"
      aria-label="Video đáp án"
      aria-roledescription="băng chuyền"
    >
      <div className="plp-video-carousel__nav">
        <button
          type="button"
          onClick={() => move(-1)}
          disabled={items.length < 2}
          aria-label="Video trước"
        >
          <ChevronLeft size={20} />
        </button>
        <span role="status" aria-live="polite">
          Video {index + 1} / {items.length}
        </span>
        <button
          type="button"
          onClick={() => move(1)}
          disabled={items.length < 2}
          aria-label="Video tiếp theo"
        >
          <ChevronRight size={20} />
        </button>
      </div>
      <div
        className="plp-video-carousel__stage"
        draggable={!disabled}
        onDragStart={(event) => {
          event.dataTransfer.setData("text/plain", active.id);
          event.dataTransfer.effectAllowed = "copy";
        }}
        onTouchStart={(event) => {
          const touch = event.touches[0];
          touchStart.current = { x: touch.clientX, y: touch.clientY };
        }}
        onTouchEnd={(event) => {
          const start = touchStart.current;
          touchStart.current = null;
          if (!start) return;
          const touch = event.changedTouches[0];
          const dx = touch.clientX - start.x;
          if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(touch.clientY - start.y))
            move(dx < 0 ? 1 : -1);
        }}
      >
        <SignMediaChip key={active.id} media={active} hideLabel autoPlay />
      </div>
      <p className="plp-video-carousel__hint">
        Vuốt trái / phải để xem video khác. Kéo video vào ô trả lời hoặc bấm chọn bên dưới.
      </p>
      <button
        type="button"
        className="plp-btn plp-btn--outline"
        disabled={disabled}
        aria-pressed={selectedId === active.id}
        onClick={() => onSelect(active.id)}
      >
        {selectedId === active.id ? "Đã chọn video này" : "Chọn video này"}
      </button>
    </section>
  );
}

export function VisualHint({ visualHint }) {
  if (!visualHint || visualHint.type !== "subtract_circles") return null;
  const { total, remove } = visualHint;
  const remaining = total - remove;

  return (
    <div className="plp-visual-hint" aria-label={`Minh họa ${total} hình tròn gạch bỏ ${remove}`}>
      <div className="plp-visual-hint__circles">
        {Array.from({ length: total }).map((_, idx) => {
          const crossed = idx >= remaining;
          return (
            <span
              key={idx}
              className={`plp-circle ${crossed ? "plp-circle--crossed" : ""}`}
              aria-hidden="true"
            >
              {crossed ? "✕" : ""}
            </span>
          );
        })}
      </div>
      <span className="plp-visual-hint__caption">
        {total} hình tròn, gạch bỏ {remove} → còn {remaining}
      </span>
    </div>
  );
}

export function SignMathExercise({ exercise, value, status, onChange }) {
  return (
    <div className="plp-exercise">
      <div className="plp-math-expr" aria-label="Biểu thức phép tính bằng ký hiệu">
        {exercise.expression.map((part, idx) => {
          if (part.kind === "operator") {
            return (
              <span key={idx} className="plp-math-expr__op">
                {part.value}
              </span>
            );
          }
          if (part.kind === "unknown") {
            return (
              <span key={idx} className="plp-math-expr__unknown">
                {part.value}
              </span>
            );
          }
          if (part.kind === "emoji_group") {
            return (
              <div key={idx} className="plp-math-expr__emoji" aria-label={part.label}>
                <span>{part.value}</span>
                <small>{part.label}</small>
              </div>
            );
          }
          return (
            <div key={idx} className="plp-math-expr__sign">
              <SignMediaChip media={part} hideLabel />
            </div>
          );
        })}
      </div>

      <div className="plp-options-grid" role="radiogroup" aria-label={exercise.prompt}>
        {exercise.options.map((opt, index) => {
          const selected = value === opt.id;
          const isCorrect = status === "correct" && opt.id === exercise.correctOptionId;
          const isWrong = status === "wrong" && selected;

          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={status === "correct"}
              className={`plp-option-card ${selected ? "is-selected" : ""} ${
                isCorrect ? "is-correct" : ""
              } ${isWrong ? "is-wrong" : ""}`}
              onClick={() => onChange(opt.id)}
            >
              <span className="plp-option-card__letter">{String.fromCharCode(65 + index)}</span>
              <SignMediaChip media={opt} hideLabel />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function VideoFillBlankExercise({ exercise, value, status, onChange }) {
  const [dragOver, setDragOver] = useState(false);
  const selectedOption = exercise.options.find((o) => o.id === value);

  return (
    <div className="plp-exercise">
      <div className="plp-sentence-box">
        <p className="plp-sentence-box__text">
          {exercise.sentenceBefore && <span>{exercise.sentenceBefore} </span>}
          <button
            type="button"
            className={`plp-blank-slot ${selectedOption ? "is-filled" : ""} ${
              dragOver ? "is-drag-over" : ""
            } ${status === "correct" ? "is-correct" : ""} ${status === "wrong" ? "is-wrong" : ""}`}
            onClick={() => {
              if (status !== "correct" && selectedOption) onChange(null);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (status !== "correct") setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (status === "correct") return;
              const droppedId = e.dataTransfer.getData("text/plain");
              if (exercise.options.some((option) => option.id === droppedId)) onChange(droppedId);
            }}
            aria-label={
              selectedOption
                ? `Đã chọn ${selectedOption.label}. Nhấn để bỏ chọn.`
                : "Ô trống: kéo hoặc chạm video bên dưới để điền"
            }
          >
            {selectedOption ? (
              <span className="plp-blank-slot__filled">
                <Hand size={15} />
                {selectedOption.label}
              </span>
            ) : (
              <span>___ (thả/chọn video)</span>
            )}
          </button>
          {exercise.sentenceAfter && <span> {exercise.sentenceAfter}</span>}
          {exercise.hintWord && (
            <strong className="plp-sentence-box__hint"> {exercise.hintWord}</strong>
          )}
        </p>
      </div>

      <VideoAnswerCarousel
        items={exercise.options}
        selectedId={value}
        disabled={status === "correct"}
        onSelect={onChange}
      />
    </div>
  );
}

export function ReverseVideoFillBlankExercise({ exercise, value, status, onChange }) {
  const selectedOption = exercise.options.find((o) => o.id === value);

  return (
    <div className="plp-exercise">
      <div className="plp-reverse-stage">
        <SignMediaChip media={exercise.media} hideLabel autoPlay />
      </div>

      <div className="plp-sentence-box">
        <p className="plp-sentence-box__text">
          {exercise.sentenceBefore && <span>{exercise.sentenceBefore} </span>}
          <span
            className={`plp-blank-slot plp-blank-slot--inline ${
              selectedOption ? "is-filled" : ""
            } ${status === "correct" ? "is-correct" : ""} ${status === "wrong" ? "is-wrong" : ""}`}
          >
            {selectedOption ? selectedOption.label : "___"}
          </span>
          {exercise.sentenceAfter && <span> {exercise.sentenceAfter}</span>}
        </p>
      </div>

      <div className="plp-text-choices" role="radiogroup" aria-label={exercise.prompt}>
        {exercise.options.map((opt, idx) => {
          const selected = value === opt.id;
          const isCorrect = status === "correct" && opt.id === exercise.correctOptionId;
          const isWrong = status === "wrong" && selected;

          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={status === "correct"}
              onClick={() => onChange(opt.id)}
              className={`plp-text-choice ${selected ? "is-selected" : ""} ${
                isCorrect ? "is-correct" : ""
              } ${isWrong ? "is-wrong" : ""}`}
            >
              <span className="plp-text-choice__idx">{String.fromCharCode(65 + idx)}</span>
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function MatchPairsExercise({ exercise, onComplete, onMistake }) {
  const [leftItems] = useState(() =>
    shuffleArray(exercise.pairs.map((p) => ({ id: p.id, media: p.left }))),
  );
  const [rightItems] = useState(() =>
    shuffleArray(exercise.pairs.map((p) => ({ id: p.id, ...p.right }))),
  );

  const [selectedLeft, setSelectedLeft] = useState(null);
  const [selectedRight, setSelectedRight] = useState(null);
  const [matchedIds, setMatchedIds] = useState([]);
  const [wrongPair, setWrongPair] = useState(null);

  function tryMatch(leftId, rightId) {
    if (!leftId || !rightId) return;
    if (leftId === rightId) {
      const next = [...matchedIds, leftId];
      setMatchedIds(next);
      setSelectedLeft(null);
      setSelectedRight(null);
      setWrongPair(null);
      if (next.length === exercise.pairs.length) {
        onComplete();
      }
    } else {
      setWrongPair({ leftId, rightId });
      onMistake();
      setTimeout(() => {
        setSelectedLeft(null);
        setSelectedRight(null);
        setWrongPair(null);
      }, 650);
    }
  }

  return (
    <div className="plp-exercise">
      <div className="plp-match-progress">
        <span>
          Đã nối: <strong>{matchedIds.length}</strong>/{exercise.pairs.length} cặp
        </span>
      </div>

      <div className="plp-match-board">
        <div className="plp-match-col" aria-label="Cột video ký hiệu">
          {leftItems.map((item) => {
            const matched = matchedIds.includes(item.id);
            const active = selectedLeft === item.id;
            const wrong = wrongPair?.leftId === item.id;

            return (
              <button
                key={item.id}
                type="button"
                disabled={matched}
                onClick={() => {
                  const nextLeft = active ? null : item.id;
                  setSelectedLeft(nextLeft);
                  if (nextLeft && selectedRight) tryMatch(nextLeft, selectedRight);
                }}
                className={`plp-match-card ${active ? "is-selected" : ""} ${
                  matched ? "is-matched" : ""
                } ${wrong ? "is-wrong" : ""}`}
              >
                <SignMediaChip media={item.media} compact hideLabel />
                {matched && (
                  <span className="plp-match-card__check">
                    <Check size={14} /> Đúng
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="plp-match-col" aria-label="Cột nghĩa hoặc hình ảnh">
          {rightItems.map((item) => {
            const matched = matchedIds.includes(item.id);
            const active = selectedRight === item.id;
            const wrong = wrongPair?.rightId === item.id;

            return (
              <button
                key={item.id}
                type="button"
                disabled={matched}
                onClick={() => {
                  const nextRight = active ? null : item.id;
                  setSelectedRight(nextRight);
                  if (selectedLeft && nextRight) tryMatch(selectedLeft, nextRight);
                }}
                className={`plp-match-card plp-match-card--right ${active ? "is-selected" : ""} ${
                  matched ? "is-matched" : ""
                } ${wrong ? "is-wrong" : ""}`}
              >
                {item.emoji && <span className="plp-match-card__emoji">{item.emoji}</span>}
                <span className="plp-match-card__label">{item.label}</span>
                {matched && <Check size={16} className="plp-match-card__tick" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function OrderSentenceExercise({ exercise, value = [], status, onChange }) {
  const [pool] = useState(() => shuffleArray(exercise.tokens));
  const [previewIdx, setPreviewIdx] = useState(-1);
  const previewTimer = useRef(null);
  useEffect(() => () => clearInterval(previewTimer.current), []);

  const selectedTokens = value
    .map((id) => exercise.tokens.find((t) => t.id === id))
    .filter(Boolean);
  const availableTokens = pool.filter((t) => !value.includes(t.id));

  function previewSequence() {
    if (!selectedTokens.length) return;
    clearInterval(previewTimer.current);
    let i = 0;
    setPreviewIdx(0);
    previewTimer.current = setInterval(() => {
      i += 1;
      if (i >= selectedTokens.length) {
        clearInterval(previewTimer.current);
        setPreviewIdx(-1);
      } else {
        setPreviewIdx(i);
      }
    }, 900);
  }

  return (
    <div className="plp-exercise">
      <div className="plp-order-tray" aria-label="Thứ tự câu đã xếp">
        <div className="plp-order-tray__head">
          <span>
            Chuỗi của bạn ({selectedTokens.length}/{exercise.tokens.length})
          </span>
          <div className="plp-order-tray__actions">
            {selectedTokens.length > 0 && status !== "correct" && (
              <button type="button" className="plp-mini-btn" onClick={() => onChange([])}>
                <RotateCcw size={13} /> Xếp lại
              </button>
            )}
            {selectedTokens.length > 1 && (
              <button type="button" className="plp-mini-btn" onClick={previewSequence}>
                <Play size={13} /> Xem chuỗi
              </button>
            )}
          </div>
        </div>

        <div className="plp-order-slots">
          {exercise.tokens.map((_, idx) => {
            const tok = selectedTokens[idx];
            const isHighlighted = previewIdx === idx;
            return tok ? (
              <button
                key={tok.id}
                type="button"
                disabled={status === "correct"}
                onClick={() => onChange(value.filter((id) => id !== tok.id))}
                className={`plp-order-chip is-placed ${isHighlighted ? "is-playing" : ""} ${
                  status === "correct" ? "is-correct" : ""
                } ${status === "wrong" ? "is-wrong" : ""}`}
                title="Nhấn để bỏ khỏi vị trí này"
              >
                <span className="plp-order-chip__num">{idx + 1}</span>
                <SignMediaChip media={tok} hideLabel />
              </button>
            ) : (
              <div
                key={idx}
                className="plp-order-slot-empty"
                onDragOver={(event) => {
                  if (status !== "correct") event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (status === "correct") return;
                  const id = event.dataTransfer.getData("text/plain");
                  if (availableTokens.some((token) => token.id === id)) {
                    const next = [...value];
                    next.splice(idx, 0, id);
                    onChange(next);
                  }
                }}
                aria-label={`Vị trí ${idx + 1}: thả video để thêm vào chuỗi`}
              >
                <span>{idx + 1}</span>
              </div>
            );
          })}
        </div>
      </div>

      {availableTokens.length > 0 && (
        <VideoAnswerCarousel
          items={availableTokens}
          disabled={status === "correct"}
          onSelect={(id) => onChange([...value, id])}
        />
      )}
    </div>
  );
}
