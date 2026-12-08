import { Check, X } from "lucide-react";
import PracticeVideo from "./PracticeVideo";

const letters = ["A", "B", "C", "D", "E"];

function statusLabel(correct, incorrect, selected) {
  if (correct) return <span className="practice-choice__status"><Check size={16} aria-hidden="true" /> Đúng</span>;
  if (incorrect) return <span className="practice-choice__status"><X size={16} aria-hidden="true" /> Sai</span>;
  if (selected) return <span className="practice-choice__status">Đã chọn</span>;
  return null;
}

export function AnswerFeedback({ feedback, matching }) {
  if (!feedback) return null;
  const Icon = feedback.correct ? Check : X;
  const title = feedback.correct ? "Chính xác!" : matching ? "Chưa chính xác, hãy thử lại." : "Chưa chính xác.";
  return (
    <div className={`practice-feedback practice-feedback--${feedback.correct ? "correct" : "wrong"}`} role="status">
      <Icon size={22} aria-hidden="true" />
      <div>
        <strong>{title}</strong>
        {feedback.explanation && <p>{feedback.explanation}</p>}
      </div>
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
            <div className="practice-match-card" key={id} data-correct={matched} data-wrong={!!wrong && !matched}
              data-selected={selected === id}>
              <PracticeVideo url={videoUrl} label={`Video ${index + 1}`} />
              <button className="practice-choice" aria-pressed={selected === id} disabled={disabled || matched}
                onClick={() => onSelect(id)}>
                <span>{matched ? termText.get(videos.get(id)) : `Video ${index + 1}`}</span>
                {statusLabel(matched, wrong, selected === id)}
              </button>
            </div>
          );
        })}
      </section>
      <section>
        <h3>Từ vựng</h3>
        {round.options.map(({ id, term }) => {
          const matched = terms.has(id);
          const wrong = feedback && !feedback.correct && feedback.optionId === id;
          return (
            <button className="practice-choice practice-match-term" key={id} disabled={disabled || !selected || matched}
              data-correct={matched} data-wrong={!!wrong && !matched} onClick={() => onAnswer(selected, id)}>
              <span>{term}</span>{statusLabel(matched, wrong, false)}
            </button>
          );
        })}
      </section>
    </div>
  );
}

export function QuizRound({ round, selected, onSelect, feedback, disabled }) {
  const [item] = round.items;
  const revealed = new Map(feedback?.revealedOptions.map(({ id, term }) => [id, term]));
  return (
    <div className="practice-quiz" data-practice-media>
      {item.videoUrl && (
        <div className="practice-quiz__prompt-video">
          <PracticeVideo url={item.videoUrl} label="Video câu hỏi" />
        </div>
      )}
      <div className="practice-options" role="group" aria-label="Chọn một đáp án">
        {round.options.map(({ id, term, videoUrl }, index) => {
          const correct = feedback?.correctOptionId === id;
          const wrong = !!feedback && !feedback.correct && feedback.optionId === id;
          return (
            <div className="practice-option" key={id} data-correct={correct} data-wrong={wrong}
              data-selected={selected === id}>
              {videoUrl && <PracticeVideo url={videoUrl} label={`Video đáp án ${letters[index]}`} />}
              <button className="practice-choice" aria-pressed={selected === id} disabled={disabled}
                onClick={() => onSelect(id)}>
                <span><b>{letters[index]}</b> {term ?? revealed.get(id) ?? `Chọn video ${letters[index]}`}</span>
                {statusLabel(correct, wrong, selected === id)}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
