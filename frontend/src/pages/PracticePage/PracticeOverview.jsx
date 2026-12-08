import { useId, useRef, useState } from "react";
import { ArrowRight, Check, Clock, History, Play, X } from "lucide-react";
import { Link } from "react-router-dom";
import Modal from "../../components/ui/Modal";
import { uuid } from "../../utils/uuid";
import { practiceGameApi } from "../../services/practiceGameApi";
import { games, roundChoices } from "./practiceGames";

function Illustration({ game }) {
  return (
    <div className={`practice-art practice-art--${games[game].theme}`} aria-hidden="true">
      {game === "MATCHING" && (
        <div className="practice-art__pairs">
          <span><Play /> <i /> <b>Xin chào</b></span>
          <span><Play /> <i /> <b>Tạm biệt</b></span>
        </div>
      )}
      {game === "CONTEXT" && (
        <div className="practice-art__context">
          <b>Khi gặp bạn, em nói <span>___</span></b>
          <div><span><Play /></span><span><Check /></span><span><Play /></span></div>
        </div>
      )}
      {game === "GUESS_MEANING" && (
        <div className="practice-art__guess">
          <span><Play /></span>
          <div><b>Xin lỗi</b><b>Xin chào</b></div>
        </div>
      )}
      {game === "FIND_SIGN" && (
        <div className="practice-art__find">
          <b>Tạm biệt</b>
          <div><span><Play /></span><span><Check /></span><span><Play /></span><span><Play /></span></div>
        </div>
      )}
    </div>
  );
}

export default function PracticeOverview({ available, loading, error, retry, onStart }) {
  const [setup, setSetup] = useState(null);
  return (
    <>
      <header className="practice-hero">
        <div>
          <p className="practice-eyebrow">Học qua trò chơi</p>
          <h1>Luyện tập</h1>
          <p>Củng cố từ vựng và phản xạ ngôn ngữ ký hiệu thông qua những trò chơi tương tác.</p>
        </div>
        <Link className="practice-button" to="?history=1"><History size={19} /> Lịch sử luyện tập</Link>
      </header>
      {error && (
        <div className="practice-notice" role="alert">
          <p>Không tải được danh sách trò chơi. {error.message}</p>
          <button className="practice-button" onClick={retry}>Thử lại</button>
        </div>
      )}
      {loading && <p className="practice-loading" role="status">Đang tải trò chơi…</p>}
      <section className="practice-grid" aria-label="Trò chơi tự luyện" aria-busy={loading}>
        {Object.entries(games).map(([game, { title, description, theme, Icon }]) => {
          const counts = available?.find((item) => item.game === game)?.availableRounds ?? [];
          return (
            <article className={`practice-card practice-theme--${theme}`} key={game}>
              <Illustration game={game} />
              <div className="practice-card__body">
                <span className="practice-icon"><Icon size={21} aria-hidden="true" /></span>
                <h2>{title}</h2>
                <p>{description}</p>
                <button className="practice-button practice-button--tinted" disabled={loading || !!error}
                  aria-label={`Tự luyện · ${title}`} onClick={() => setSetup({ game, counts })}>
                  Tự luyện <ArrowRight size={18} aria-hidden="true" />
                </button>
              </div>
            </article>
          );
        })}
      </section>
      {setup && <PracticeSetup {...setup} onClose={() => setSetup(null)} onStart={onStart} />}
    </>
  );
}

export function PracticeSetup({ game, counts, onClose, onStart }) {
  const id = useId();
  const { theme, title } = games[game];
  const [available, setAvailable] = useState(counts);
  const [pending, setPending] = useState(null);
  const [error, setError] = useState("");
  const requests = useRef(new Map());
  const locked = useRef(false);

  async function start(rounds) {
    if (locked.current) return;
    locked.current = true;
    setPending(rounds);
    setError("");
    if (!requests.current.has(rounds)) requests.current.set(rounds, uuid());
    try {
      const session = await practiceGameApi.start({ requestId: requests.current.get(rounds), game, rounds });
      onStart(session);
    } catch (failure) {
      if (failure.code === "PRACTICE_INSUFFICIENT_CONTENT") {
        setAvailable(failure.details.availableRounds ?? []);
        setError("Chưa đủ dữ liệu cho số lượt này. Hãy chọn số lượt đang khả dụng.");
      } else {
        setError(failure.message);
      }
    } finally {
      setPending(null);
      locked.current = false;
    }
  }

  return (
    <Modal className={`practice-modal practice-theme--${theme}`} onClose={onClose}
      closeOnEscape={pending === null} closeOnOutside={pending === null}
      labelledBy={id} describedBy={`${id}-description`}>
      <div className="practice-modal__heading">
        <h2 id={id}>Tự luyện · {title}</h2>
        <button className="practice-icon-button" aria-label="Đóng" disabled={pending !== null} onClick={onClose}>
          <X size={20} />
        </button>
      </div>
      <p id={`${id}-description`}>Bạn muốn luyện tập bao nhiêu lượt?</p>
      <div className="practice-round-choices">
        {roundChoices.map((rounds) => (
          <button key={rounds} className="practice-button" disabled={pending !== null || !available.includes(rounds)}
            onClick={() => start(rounds)}>
            <strong>{rounds} lượt</strong>
            <span><Clock size={15} aria-hidden="true" /> Khoảng {rounds / 5 * 2} phút</span>
          </button>
        ))}
      </div>
      {pending !== null && <p role="status">Đang chuẩn bị {pending} lượt…</p>}
      {available.length === 0 && <p>Trò chơi này chưa đủ nội dung cho một phiên luyện tập.</p>}
      {available.length > 0 && available.length < roundChoices.length && (
        <p>Trò chơi hiện có nội dung cho tối đa {Math.max(...available)} lượt mỗi phiên.</p>
      )}
      {error && <p className="practice-error" role="alert">{error}</p>}
    </Modal>
  );
}
