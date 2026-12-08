import { useRef } from "react";
import { ArrowLeft, ChevronRight, History, RotateCcw, Trophy } from "lucide-react";
import { Link } from "react-router-dom";
import PracticeVideo from "./PracticeVideo";
import { games, practiceAccuracy, practiceDate, practiceDuration } from "./practiceGames";

export function PracticeHistory({ entries, selected, onFilter, children }) {
  return (
    <>
      <header className="practice-hero">
        <div>
          <Link className="practice-back" to="/practice"><ArrowLeft size={17} /> Luyện tập</Link>
          <h1>Lịch sử luyện tập</h1>
        </div>
        <label className="practice-filter">
          Trò chơi
          <select value={selected} onChange={(event) => onFilter(event.target.value)}>
            <option value="">Tất cả trò chơi</option>
            {Object.entries(games).map(([key, { title }]) => <option key={key} value={key}>{title}</option>)}
          </select>
        </label>
      </header>
      {children}
      {!!entries?.length && (
        <ul className="practice-history">
          {entries.map((entry) => {
            const game = games[entry.game];
            return (
              <li className={`practice-history__item practice-theme--${game.theme}`} key={entry.id}>
                <span className="practice-icon"><game.Icon size={23} aria-hidden="true" /></span>
                <div>
                  <h2>{game.title}</h2>
                  <time dateTime={entry.finishedAt}>{practiceDate(entry.finishedAt)}</time>
                </div>
                <p><strong>{practiceAccuracy(entry.accuracy)}</strong> chính xác · {entry.totalRounds} lượt · {practiceDuration(entry.durationSeconds)}</p>
                <Link className="practice-button" to={`?result=${entry.id}&from=history${selected ? `&game=${encodeURIComponent(selected)}` : ""}`}
                  aria-label={`Xem chi tiết phiên ${game.title} ngày ${practiceDate(entry.finishedAt)}`}>
                  Xem chi tiết <ChevronRight size={17} aria-hidden="true" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {entries?.length === 0 && (
        <div className="practice-panel practice-empty">
          <History size={28} aria-hidden="true" />
          <p>{selected ? "Bạn chưa có phiên hoàn thành cho trò chơi này." :
            "Bạn chưa có lịch sử luyện tập. Hãy bắt đầu trò chơi đầu tiên!"}</p>
          <Link className="practice-button practice-button--primary" to="/practice">Chọn trò chơi</Link>
        </div>
      )}
    </>
  );
}

export function PracticeResult({ result, onReplay, historyLink, replayPending }) {
  const { summary, review } = result;
  const { title, theme } = games[summary.game];
  const reviewHeading = useRef(null);
  const stats = [
    ["Tổng số lượt", summary.totalRounds],
    ["Đúng lần đầu", summary.firstTryCorrect],
    ["Sai lần đầu", summary.firstTryWrong],
    ["Độ chính xác", practiceAccuracy(summary.accuracy)],
    ["Thời gian luyện tập", practiceDuration(summary.durationSeconds)],
    ["Số lần thử sai", summary.wrongAttempts],
  ];

  return (
    <div className={`practice-result practice-theme--${theme}`}>
      <header className="practice-hero">
        <div>
          {historyLink && <Link className="practice-back" to={historyLink}><ArrowLeft size={17} /> Lịch sử luyện tập</Link>}
          <p className="practice-eyebrow">{title}</p>
          <h1>Hoàn thành luyện tập!</h1>
          <time dateTime={summary.finishedAt}>{practiceDate(summary.finishedAt)}</time>
        </div>
        <span className="practice-medal"><Trophy size={42} aria-hidden="true" /></span>
      </header>
      <dl className="practice-stats">
        {stats.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <div className="practice-actions">
        <button className="practice-button practice-button--primary" disabled={replayPending} onClick={() => onReplay(summary)}>
          <RotateCcw size={18} aria-hidden="true" /> {replayPending ? "Đang tạo phiên…" : "Chơi lại"}
        </button>
        {review.length > 0 && (
          <button className="practice-button" onClick={() => reviewHeading.current?.focus()}>
            Ôn lại câu sai
          </button>
        )}
        <Link className="practice-button" to="/practice">Chọn trò chơi khác</Link>
        <Link className="practice-back" to="/practice"><ArrowLeft size={16} /> Quay về trang Luyện tập</Link>
      </div>
      {review.length > 0 && (
        <section className="practice-review" data-practice-media aria-labelledby="practice-review-heading">
          <h2 id="practice-review-heading" ref={reviewHeading} tabIndex={-1}>Ôn lại câu sai</h2>
          {review.map((item) => (
            <article className="practice-panel practice-review__item" key={item.questionId}>
              <PracticeVideo url={item.videoUrl} label={`Video ký hiệu ${item.term}`} />
              <div>
                <h3>{item.term}</h3>
                <p>{item.prompt}</p>
                <p><strong>Bạn đã chọn</strong> {item.selectedTerms.join(", ")}</p>
                <p><strong>Đáp án đúng</strong> {item.term}</p>
                {item.explanation && <p>{item.explanation}</p>}
              </div>
            </article>
          ))}
        </section>
      )}
    </div>
  );
}
