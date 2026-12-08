import TestProgress from "./TestProgress";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import VideoPlayerFrame from "../src/components/VideoPlayerFrame/VideoPlayerFrame";
import QuizPage from "../src/pages/QuizPage/QuizPage";
import QuizResultPage from "../src/pages/QuizResultPage/QuizResultPage";
import { ConfirmProvider } from "../src/components/ui/ConfirmDialog";
import { learningApi } from "../src/services/api";
import "../src/index.css";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const root = createRoot(document.getElementById("root")),
  results = [];
const check = (name, ok) => {
  results.push(`${ok ? "PASS" : "FAIL"} ${name}`);
  document.getElementById("results").textContent = results.join("\n");

  if (!ok) {
    throw Error(name);
  }
};

const click = async (el) => {
  if (!el) {
    throw Error("Missing button");
  }

  await act(async () => el.click());
};

const button = (text) =>
  [...document.querySelectorAll("button")].find((el) => el.textContent.includes(text));
const tick = async (ms) => act(async () => new Promise((resolve) => setTimeout(resolve, ms)));
let submitted = [];
const questions = [1, 2].map((id) => ({
  id,
  target: "SECRET ANSWER",
  options: [
    { key: "A", title: "Sai" },
    { key: "B", title: "Đúng" },
  ],
}));

learningApi.quiz = async () => ({ chapterId: 1, durationSeconds: 60, questions });
learningApi.checkQuiz = async (id, body) => ({
  correct: body.selectedOptionId === "B",
  correctOptionId: "B",
});
learningApi.submitQuiz = async (id, body) => {
  submitted.push(body);

  const review = questions.map((q) => ({
    id: q.id,
    title: "Quan sát ký hiệu",
    selectedOptionId: body.answers[q.id] || "",
    correctOptionId: "B",
    correct: body.answers[q.id] === "B",
  }));

  return {
    id: 1,
    chapterId: 1,
    score: review.filter((r) => r.correct).length * 50,
    correctCount: review.filter((r) => r.correct).length,
    totalQuestions: 2,
    xp: 0,
    review,
  };
};

const quizApp = () => (
  <MemoryRouter initialEntries={["/learning-path/quiz/1"]}>
    <TestProgress>
      <ConfirmProvider>
        <Routes>
          <Route path="/learning-path/quiz/:quizId" element={<QuizPage />} />
          <Route path="/learning-path/quiz/:quizId/result" element={<QuizResultPage />} />
        </Routes>
      </ConfirmProvider>
    </TestProgress>
  </MemoryRouter>
);

try {
  await act(async () => root.render(<VideoPlayerFrame />));
  check(
    "missing video is explicit placeholder with no pretend play",
    document.body.textContent.includes("Video đang được cập nhật") &&
      !document.querySelector("video") &&
      !button("Phát video"),
  );
  await act(async () => root.render(quizApp()));
  await tick(30);
  check(
    "quiz starts at question 1 and configured countdown",
    document.body.textContent.includes("Câu 1 / 2") &&
      document.querySelector(".quiz__timer-value").textContent.trim() === "1:00",
  );
  check("answer hidden from question media", !document.body.textContent.includes("SECRET ANSWER"));
  await click(document.querySelectorAll(".quiz-answer")[0]);
  check(
    "clicked wrong answer turns red",
    document.querySelector(".quiz-answer--incorrect")?.textContent.includes("Sai"),
  );
  check("answer remains on current question", document.body.textContent.includes("Câu 1 / 2"));
  await click(button("Câu tiếp theo"));
  check("manual next works", document.body.textContent.includes("Câu 2 / 2"));
  await click(button("Câu trước"));
  check("previous preserves answer", !!document.querySelector(".quiz-answer--incorrect"));
  await click(button("Nộp bài"));
  check(
    "partial submit lists unanswered count",
    document.querySelector('[role="dialog"]')?.textContent.includes("Còn 1 câu chưa trả lời"),
  );
  await click(
    [...document.querySelectorAll('[role="dialog"] button')].find(
      (el) => el.textContent === "Nộp bài",
    ),
  );
  check(
    "result reflects actual submitted answers",
    submitted.length === 1 && document.body.textContent.includes("0 / 2"),
  );
  check(
    "review tab semantics",
    document.querySelector('[role="tab"][aria-selected="true"]')?.getAttribute("aria-controls") ===
      document.querySelector('[role="tabpanel"]')?.id,
  );
  await click(button("Xem lại video"));
  check(
    "review video modal fallback",
    document.querySelector('[role="dialog"]')?.textContent.includes("Video đang được cập nhật"),
  );
  await act(async () => root.render(<div />));
  submitted = [];
  learningApi.quiz = async () => ({ chapterId: 1, durationSeconds: 1, questions });
  await act(async () => root.render(quizApp()));
  await tick(1500);
  check(
    "expiry automatically submits once including unanswered questions",
    submitted.length === 1 &&
      Object.keys(submitted[0].answers).length === 0 &&
      document.body.textContent.includes("Kết quả"),
  );
} catch (error) {
  document.getElementById("results").textContent += "\nERROR " + error.stack;
}
