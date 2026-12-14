import { useEffect, useId, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import Modal from "../../components/ui/Modal";
import { practiceGameApi } from "../../services/practiceGameApi";
import { uuid } from "../../utils/uuid";
import { games } from "./practiceGames";
import { AnswerFeedback, MatchingRound, QuizRound } from "./PracticeRounds";

export default function PracticePlay({ initial, onExit, onResult, reload }) {
  const [session, setSession] = useState(initial);
  const [heldRound, setHeldRound] = useState(null);
  const [feedback, setFeedback] = useState(null);
  const [selected, setSelected] = useState(null);
  const [retryAnswer, setRetryAnswer] = useState(null);
  const [exitOpen, setExitOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [exitError, setExitError] = useState("");
  const locked = useRef(false);
  const mediaPanel = useRef(null);
  const formId = useId();
  const { summary } = session;
  const { title, theme } = games[summary.game];
  const matching = summary.game === "MATCHING";
  const round = heldRound ?? session.round;
  const reviewed = !!heldRound;
  const disabled = pending || reviewed || !!retryAnswer;
  const inProgress = summary.status === "IN_PROGRESS";

  useEffect(() => {
    if (!inProgress) return;
    function confirmUnload(event) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", confirmUnload);
    return () => window.removeEventListener("beforeunload", confirmUnload);
  }, [inProgress]);

  async function run(work, report = setError) {
    if (locked.current) return;
    locked.current = true;
    setPending(true);
    report(null);
    try {
      await work();
    } catch (failure) {
      report(failure);
    } finally {
      setPending(false);
      locked.current = false;
    }
  }

  function submitAnswer(questionId, optionId) {
    const submission = retryAnswer ?? { requestId: uuid(), questionId, optionId };
    if (!round || !submission.questionId || !submission.optionId) return;
    void run(async () => {
      setRetryAnswer(submission);
      const checked = await practiceGameApi.answer(summary.id, submission);
      setRetryAnswer(null);
      const answer = checked.feedback;
      if (!matching) {
        setHeldRound(round);
      } else {
        if (checked.session.round?.number !== round.number) {
          const { questionId: matchedQuestion, optionId: matchedOption } = answer;
          setHeldRound({ ...round, matches: [...round.matches, { questionId: matchedQuestion, optionId: matchedOption }] });
        }
        setSelected(null);
      }
      setSession(checked.session);
      setFeedback(answer);
    });
  }

  function continuePractice() {
    if (!session.round) {
      void run(async () => onResult(await practiceGameApi.complete(summary.id)));
      return;
    }
    setHeldRound(null);
    setFeedback(null);
    setSelected(null);
  }

  function openExit() {
    if (!inProgress) {
      onExit();
      return;
    }
    mediaPanel.current?.querySelectorAll("video").forEach((video) => video.pause());
    setExitError("");
    setExitOpen(true);
  }

  if (!inProgress) {
    return (
      <div className="practice-panel">
        <h1>{summary.status === "COMPLETED" ? "Phiên luyện tập đã hoàn thành" : "Phiên luyện tập đã kết thúc"}</h1>
        <div className="practice-actions">
          <button className="practice-button" onClick={onExit}>Quay về trang Luyện tập</button>
          {summary.status === "COMPLETED" && (
            <button className="practice-button practice-button--primary" disabled={pending}
              onClick={() => run(async () => onResult(await practiceGameApi.result(summary.id)))}>
              Xem kết quả
            </button>
          )}
        </div>
        {error && <p className="practice-error" role="alert">{error.message}</p>}
      </div>
    );
  }

  return (
    <div className={`practice-play practice-theme--${theme}`}>
      <header className="practice-play__header">
        <button className="practice-button" onClick={openExit} disabled={pending}>
          <ArrowLeft size={18} aria-hidden="true" /> Thoát
        </button>
        <h1>{title}</h1>
        <div className="practice-progress">
          <div>
            <span id={`${formId}-progress`}>{summary.completedRounds}/{summary.totalRounds} {matching ? "cặp" : "lượt"} đã hoàn thành</span>
            <span>Đúng lần đầu {summary.firstTryCorrect}</span>
          </div>
          <progress aria-labelledby={`${formId}-progress`} value={summary.completedRounds} max={summary.totalRounds} />
        </div>
      </header>

      <section className="practice-panel" aria-busy={pending} ref={mediaPanel}>
        {round ? (
          <>
            <p className="practice-eyebrow">{matching ? "Nhóm" : "Lượt"} {round.number}/{matching ? summary.totalRounds / 5 : summary.totalRounds}</p>
            <h2>{round.prompt}</h2>
            {matching && <p>Kéo video thả vào từ tương ứng. Chạm video để phóng to. Bạn cũng có thể chọn Video rồi chọn từ để ghép.</p>}
            {matching ? (
              <MatchingRound key={round.number} round={round} selected={selected} onSelect={(id) => {
                setSelected(id);
                setFeedback(null);
              }} onAnswer={submitAnswer} feedback={feedback} disabled={disabled} />
            ) : (
              <QuizRound key={round.number} round={round} selected={selected} onSelect={setSelected}
                feedback={feedback} disabled={disabled} />
            )}
            <AnswerFeedback feedback={feedback} matching={matching} />
          </>
        ) : <h2>Bạn đã hoàn thành tất cả các lượt.</h2>}
        {error && (
          <div className="practice-notice" role="alert">
            <p>{error.message}</p>
            {retryAnswer && (
              <div className="practice-actions">
                {error.status !== 409 && <button className="practice-button" disabled={pending}
                  onClick={() => submitAnswer()}>Gửi lại đáp án</button>}
                <button className="practice-button" disabled={pending} onClick={reload}>Tải lại lượt chơi</button>
              </div>
            )}
          </div>
        )}
        <div className="practice-actions practice-actions--end">
          {pending && <span role="status">Đang xử lý…</span>}
          {(reviewed || !round) && (
            <button className="practice-button practice-button--primary" onClick={continuePractice} disabled={pending}>
              {session.round ? "Tiếp tục" : "Xem kết quả"} <ArrowRight size={18} aria-hidden="true" />
            </button>
          )}
          {!matching && round && !reviewed && !retryAnswer && (
            <button className="practice-button practice-button--primary" disabled={pending || !selected}
              onClick={() => submitAnswer(round.items[0].id, selected)}>
              Kiểm tra đáp án
            </button>
          )}
        </div>
      </section>

      {exitOpen && (
        <Modal className="practice-modal" onClose={() => setExitOpen(false)} closeOnEscape={!pending}
          closeOnOutside={!pending} labelledBy={formId} describedBy={`${formId}-exit`}>
          <h2 id={formId}>Thoát luyện tập?</h2>
          <p id={`${formId}-exit`}>Bạn chưa hoàn thành phiên luyện tập. Bạn có muốn thoát không?</p>
          {exitError && <p className="practice-error" role="alert">{exitError}</p>}
          <div className="practice-actions">
            <button className="practice-button practice-button--primary" disabled={pending}
              onClick={() => setExitOpen(false)}>Tiếp tục luyện tập</button>
            <button className="practice-button" disabled={pending} onClick={() => run(async () => {
              await practiceGameApi.abandon(summary.id);
              onExit();
            }, (failure) => setExitError(failure?.message ?? ""))}>
              {pending ? "Đang thoát…" : "Thoát luyện tập"}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
