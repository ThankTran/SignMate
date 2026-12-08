import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { practiceGameApi } from "../../services/practiceGameApi";
import { uuid } from "../../utils/uuid";
import PracticeOverview, { PracticeSetup } from "./PracticeOverview";
import PracticePlay from "./PracticePlay";
import { PracticeHistory, PracticeResult } from "./PracticeResults";
import "./PracticePage.css";

function usePracticeResource(load) {
  const [state, setState] = useState({ load: null, data: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const retry = () => {
    setState({ load, data: null, error: null });
    setAttempt((count) => count + 1);
  };
  useEffect(() => {
    const controller = new AbortController();
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]);
    async function request() {
      try {
        const data = await load(signal);
        if (!controller.signal.aborted) setState({ load, data, error: null });
      } catch (error) {
        if (!controller.signal.aborted) setState({ load, data: null, error });
      }
    }
    void request();
    return () => controller.abort();
  }, [load, attempt]);
  const { data, error } = state.load === load ? state : { data: null, error: null };
  return { data, error, loading: data === null && error === null, retry };
}

function ResourceStatus({ error, retry, label }) {
  if (!error) {
    return (
      <div className="practice-panel practice-resource" role="status" aria-busy="true">
        <p>Đang tải {label}…</p>
        <div className="practice-skeleton" aria-hidden="true" />
        <div className="practice-skeleton" aria-hidden="true" />
      </div>
    );
  }
  return (
    <div className="practice-panel" role="alert">
      <p>Không tải được {label}. {error.message}</p>
      <div className="practice-actions">
        <button className="practice-button" onClick={retry}>Thử lại</button>
        <Link className="practice-button" to="/practice">Quay về trang Luyện tập</Link>
      </div>
    </div>
  );
}

function OverviewRoute({ onStart }) {
  const state = usePracticeResource(practiceGameApi.games);
  return <PracticeOverview available={state.data} {...state} onStart={onStart} />;
}

function PlayRoute({ id, onExit, onResult }) {
  const load = useCallback((signal) => practiceGameApi.session(id, signal), [id]);
  const state = usePracticeResource(load);
  return state.data ? <PracticePlay initial={state.data} onExit={onExit} onResult={onResult} reload={state.retry} /> :
    <ResourceStatus {...state} label="phiên luyện tập" />;
}

function HistoryRoute({ filter, onFilter }) {
  const load = useCallback((signal) => practiceGameApi.history(filter, signal), [filter]);
  const state = usePracticeResource(load);
  return (
    <PracticeHistory entries={state.data} selected={filter} onFilter={onFilter}>
      {!state.data && <ResourceStatus {...state} label="lịch sử luyện tập" />}
    </PracticeHistory>
  );
}

function ResultRoute({ id, onStart, historyLink }) {
  const load = useCallback((signal) => practiceGameApi.result(id, signal), [id]);
  const state = usePracticeResource(load);
  const [replay, setReplay] = useState(null);
  const [pending, setPending] = useState(false);
  const [replayError, setReplayError] = useState("");
  const lock = useRef(false);
  const requestId = useRef(null);

  async function startReplay(summary) {
    if (lock.current) return;
    lock.current = true;
    setPending(true);
    setReplayError("");
    requestId.current ??= uuid();
    try {
      const session = await practiceGameApi.start({
        requestId: requestId.current, game: summary.game, rounds: summary.totalRounds,
      });
      onStart(session);
    } catch (error) {
      if (error.code === "PRACTICE_INSUFFICIENT_CONTENT") {
        setReplay({ game: summary.game, counts: error.details.availableRounds ?? [] });
      } else {
        setReplayError(error.message);
      }
    } finally {
      setPending(false);
      lock.current = false;
    }
  }

  if (!state.data) return <ResourceStatus {...state} label="kết quả luyện tập" />;
  return (
    <>
      <PracticeResult result={state.data} onReplay={startReplay} historyLink={historyLink} replayPending={pending} />
      {replayError && <p className="practice-error" role="alert">{replayError} Hãy thử chơi lại.</p>}
      {replay && <PracticeSetup {...replay} onClose={() => setReplay(null)} onStart={onStart} />}
    </>
  );
}

export default function PracticePage() {
  const [search, setSearch] = useSearchParams();
  const navigate = useNavigate();
  const session = search.get("session");
  const result = search.get("result");
  const history = search.has("history");
  const filter = search.get("game") || "";
  const root = useRef(null);
  const viewKey = session ?? result ?? (history ? "history" : "overview");

  useEffect(() => {
    root.current?.scrollIntoView({ block: "start" });
  }, [viewKey]);

  function onStart(next) {
    navigate(`?session=${next.summary.id}`);
  }

  let view;
  if (session) {
    view = <PlayRoute key={session} id={session} onExit={() => navigate("/practice", { replace: true })}
      onResult={(completed) => navigate(`?result=${completed.summary.id}`, { replace: true })} />;
  } else if (result) {
    const historyLink = search.get("from") === "history" ? `?history=1${filter ? `&game=${encodeURIComponent(filter)}` : ""}` : null;
    view = <ResultRoute key={result} id={result} onStart={onStart} historyLink={historyLink} />;
  } else if (history) {
    view = <HistoryRoute filter={filter} onFilter={(game) => {
      setSearch(game ? { history: "1", game } : { history: "1" }, { replace: true });
    }} />;
  } else {
    view = <OverviewRoute onStart={onStart} />;
  }
  return <div className="practice-page" ref={root}>{view}</div>;
}
