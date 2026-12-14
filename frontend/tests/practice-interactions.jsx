import { useState } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import PracticePlay from "../src/pages/PracticePage/PracticePlay";
import { practiceGameApi } from "../src/services/practiceGameApi";
import "../src/index.css";
import "../src/pages/PracticePage/PracticePage.css";
const mode = new URLSearchParams(location.search).get("mode") || "matching";
const videoUrl = "/videos/vsl/D0001N.mp4";
const matching = mode === "matching";
const round = {
  number: 1,
  prompt: matching ? "Ghép video với từ tương ứng" : "Chọn đáp án phù hợp",
  matches: [],
  items: matching
    ? [
        { id: "q1", videoUrl },
        { id: "q2", videoUrl },
      ]
    : [{ id: "q1", videoUrl: mode === "text" ? videoUrl : null }],
  options: [
    {
      id: "a",
      term: matching || mode === "text" ? "Xin chào" : null,
      videoUrl: mode === "video" ? videoUrl : null,
    },
    {
      id: "b",
      term: matching || mode === "text" ? "Cảm ơn" : null,
      videoUrl: mode === "video" ? videoUrl : null,
    },
  ],
};
const initial = {
  summary: {
    id: "s1",
    game: matching ? "MATCHING" : mode === "text" ? "GUESS_MEANING" : "FIND_SIGN",
    status: "IN_PROGRESS",
    completedRounds: 0,
    totalRounds: matching ? 5 : 2,
    firstTryCorrect: 0,
  },
  round,
};
window.answerCalls = [];
practiceGameApi.answer = async (id, body) => {
  window.answerCalls.push(body);
  return {
    feedback: {
      correct: true,
      questionId: body.questionId,
      optionId: body.optionId,
      correctOptionId: body.optionId,
      revealedOptions: [],
    },
    session: {
      ...initial,
      round: matching
        ? { ...round, matches: [{ questionId: body.questionId, optionId: body.optionId }] }
        : { ...round, number: 2 },
    },
  };
};
function Fixture() {
  const [result, setResult] = useState(null);
  return (
    <main className="practice-page" style={{ padding: 16 }}>
      <PracticePlay initial={initial} onExit={() => {}} onResult={setResult} reload={() => {}} />
      <output hidden>{JSON.stringify(result)}</output>
    </main>
  );
}
createRoot(document.getElementById("root")).render(
  <MemoryRouter>
    <Fixture />
  </MemoryRouter>,
);
