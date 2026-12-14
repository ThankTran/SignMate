import assert from "node:assert/strict";
import test from "node:test";
import { resumableAiPracticeExam } from "../src/utils/aiPracticeResume.js";

test("opening AI practice after completing a session returns to setup", () => {
  const latest = {
    id: "completed",
    currentQuestion: 3,
    questions: [{ result: { score: 89 } }, {}, {}],
  };
  assert.equal(resumableAiPracticeExam(latest), null);
  assert.equal(latest.questions[0].result.score, 89);
});
test("an unfinished exam resumes at its saved question including existing feedback", () => {
  const active = {
    id: "active",
    currentQuestion: 1,
    questions: [{}, { result: { score: 89 } }, {}],
  };
  assert.equal(resumableAiPracticeExam(active), active);
});
test("new users and sessions without a valid question open setup", () => {
  for (const exam of [
    null,
    { questions: [], currentQuestion: 0 },
    { questions: [{}], currentQuestion: -1 },
    { questions: [{}], currentQuestion: 5 },
  ])
    assert.equal(resumableAiPracticeExam(exam), null);
});
