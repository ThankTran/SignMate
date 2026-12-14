import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Hand, Play, RotateCcw } from "lucide-react";
import { placeOrderToken } from "../../utils/orderAnswer";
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
  const gesture = useRef(null);
  const [dragPoint, setDragPoint] = useState(null);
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
        onDragStartCapture={(event) => event.preventDefault()}
        onPointerDown={(event) => {
          if (disabled || !event.isPrimary || event.button !== 0) return;
          gesture.current = {
            x: event.clientX,
            y: event.clientY,
            moved: false,
            mode: null,
            scope: event.currentTarget.closest(".plp-exercise"),
          };
        }}
        onPointerMove={(event) => {
          const start = gesture.current;
          if (!start || event.buttons === 0) return;
          const dx = event.clientX - start.x;
          const dy = event.clientY - start.y;
          if (!start.mode && Math.hypot(dx, dy) > 8) {
            start.mode = Math.abs(dx) > Math.abs(dy) ? "swipe" : "drag";
            start.moved = true;
            event.currentTarget.setPointerCapture(event.pointerId);
          }
          if (start.mode === "drag") {
            setDragPoint({ x: event.clientX, y: event.clientY });
            const target = document
              .elementFromPoint(event.clientX, event.clientY)
              ?.closest(".plp-order-slot-empty, .plp-blank-slot");
            start.target?.classList.remove("is-drag-over");
            start.target = target && start.scope?.contains(target) ? target : null;
            start.target?.classList.add("is-drag-over");
          }
        }}
        onPointerUp={(event) => {
          const start = gesture.current;
          if (!start) return;
          start.target?.classList.remove("is-drag-over");
          if (start.mode === "drag" && start.target && !disabled)
            onSelect(
              active.id,
              start.target.dataset.orderSlot === undefined
                ? undefined
                : Number(start.target.dataset.orderSlot),
            );
          if (start.mode === "swipe" && Math.abs(event.clientX - start.x) > 45)
            move(event.clientX < start.x ? 1 : -1);
          setDragPoint(null);
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            event.currentTarget.releasePointerCapture(event.pointerId);
        }}
        onPointerCancel={() => {
          gesture.current?.target?.classList.remove("is-drag-over");
          gesture.current = null;
          setDragPoint(null);
        }}
        onClickCapture={(event) => {
          if (gesture.current?.moved) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <SignMediaChip key={active.id} media={active} hideLabel autoPlay />
      </div>
      {dragPoint &&
        createPortal(
          <div className="plp-video-drag-preview" style={{ left: dragPoint.x, top: dragPoint.y }}>
            Video {index + 1}
          </div>,
          document.body,
        )}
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

      <VideoAnswerCarousel
        items={exercise.options}
        selectedId={value}
        disabled={status === "correct"}
        onSelect={onChange}
      />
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
          {leftItems.map((item, index) => {
            const matched = matchedIds.includes(item.id);
            const active = selectedLeft === item.id;
            const wrong = wrongPair?.leftId === item.id;

            return (
              <div
                key={item.id}
                className={`plp-match-card plp-match-card--video ${active ? "is-selected" : ""} ${
                  matched ? "is-matched" : ""
                } ${wrong ? "is-wrong" : ""}`}
              >
                <SignMediaChip media={item.media} compact hideLabel />
                <button
                  type="button"
                  className="plp-match-card__select"
                  disabled={matched}
                  aria-pressed={active || matched}
                  aria-label={`${matched ? "Đã nối" : active ? "Bỏ chọn" : "Chọn"} video ${index + 1}`}
                  onClick={() => {
                    const nextLeft = active ? null : item.id;
                    setSelectedLeft(nextLeft);
                    if (nextLeft && selectedRight) tryMatch(nextLeft, selectedRight);
                  }}
                >
                  <span className="plp-match-card__index">
                    Video {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="plp-match-card__selection">
                    {(active || matched) && <Check size={15} />}
                    {matched ? "Đã nối" : active ? "Đã chọn" : "Chọn"}
                  </span>
                </button>
              </div>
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

  const selectedTokens = exercise.tokens.map((_, index) =>
    exercise.tokens.find((token) => token.id === value[index]),
  );
  const selectedCount = selectedTokens.filter(Boolean).length;
  const availableTokens = pool.filter((t) => !value.includes(t.id));

  function previewSequence() {
    if (!selectedCount) return;
    clearInterval(previewTimer.current);
    let i = 0;
    const positions = selectedTokens.flatMap((token, index) => (token ? [index] : []));
    setPreviewIdx(positions[0]);
    previewTimer.current = setInterval(() => {
      i += 1;
      if (i >= positions.length) {
        clearInterval(previewTimer.current);
        setPreviewIdx(-1);
      } else {
        setPreviewIdx(positions[i]);
      }
    }, 900);
  }

  return (
    <div className="plp-exercise">
      <div className="plp-order-tray" aria-label="Thứ tự câu đã xếp">
        <div className="plp-order-tray__head">
          <span>
            Chuỗi của bạn ({selectedCount}/{exercise.tokens.length})
          </span>
          <div className="plp-order-tray__actions">
            {selectedCount > 0 && status !== "correct" && (
              <button type="button" className="plp-mini-btn" onClick={() => onChange([])}>
                <RotateCcw size={13} /> Xếp lại
              </button>
            )}
            {selectedCount > 1 && (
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
                type="button"
                key={tok.id}
                disabled={status === "correct"}
                aria-label={`Bỏ video ở vị trí ${idx + 1} để chọn lại`}
                onClick={() => onChange(value.map((id) => (id === tok.id ? null : id)))}
                className={`plp-order-chip is-placed ${isHighlighted ? "is-playing" : ""} ${
                  status === "correct" ? "is-correct" : ""
                } ${status === "wrong" ? "is-wrong" : ""}`}
              >
                <span className="plp-order-chip__num">{idx + 1}</span>
                <SignMediaChip media={tok} hideLabel autoPlay interactive={false} />
              </button>
            ) : (
              <div
                key={idx}
                className="plp-order-slot-empty"
                data-order-slot={idx}
                onDragOver={(event) => {
                  if (status !== "correct") event.preventDefault();
                }}
                onDrop={(event) => {
                  event.preventDefault();
                  if (status === "correct") return;
                  const id = event.dataTransfer.getData("text/plain");
                  if (availableTokens.some((token) => token.id === id)) {
                    onChange(placeOrderToken(value, id, exercise.tokens.length, idx));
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
          onSelect={(id, slotIndex) =>
            onChange(placeOrderToken(value, id, exercise.tokens.length, slotIndex))
          }
        />
      )}
    </div>
  );
}
