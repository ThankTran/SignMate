import test from "node:test";
import assert from "node:assert/strict";
import { initialProgress, deriveProgress, recordProgress } from "../src/utils/progress.js";

const today = new Date("2026-10-01T12:00:00");

test("shared curriculum starts at lesson one and derives totals from the catalog", () => {
  const p = deriveProgress(initialProgress(), {}, today);

  assert.equal(p.chapters.length, 4);
  assert.equal(p.chapters[0].total, 3);
  assert.equal(p.nextLesson.id, 1);
  assert.equal(
    p.totalLessons,
    p.chapters.reduce((sum, c) => sum + c.total, 0),
  );
  assert.equal(p.percent, 0);
  assert.ok(p.chapters.slice(1).every((c) => c.status === "locked"));
});
test("a repeated result cannot double XP, study time, notifications or completion", () => {
  const first = recordProgress(
    initialProgress(),
    "lesson",
    1,
    { id: "session-1", passed: true, xp: 30, durationSeconds: 90 },
    today,
  );
  const duplicate = recordProgress(
    first,
    "lesson",
    1,
    { id: "session-1", passed: true, xp: 30, durationSeconds: 90 },
    today,
  );

  assert.equal(duplicate, first);

  const p = deriveProgress(duplicate, {}, today);

  assert.equal(p.stats.xp, 30);
  assert.equal(p.stats.weeklyXp, 30);
  assert.equal(p.stats.lessonsLearned, 1);
  assert.equal(p.completedLessons, 1);
  assert.equal(p.nextLesson.id, 2);
  assert.equal(p.stats.activityHistory.at(-1).studySeconds, 90);
  assert.equal(p.leaderboard.find((r) => r.isMe).weeklyXp, 30);
});
test("quiz result, XP, notification and quest are updated together", () => {
  let s = initialProgress();

  s.completedLessons = [1, 2, 3];
  s = recordProgress(
    s,
    "quiz",
    1,
    { result: { id: "quiz-1", score: 80, xp: 40 }, elapsedSeconds: 123, answers: { 1: "B" } },
    today,
  );

  const p = deriveProgress(s, {}, today);

  assert.equal(p.chapters[0].quiz.status, "completed");
  assert.equal(p.notifications[0].path, "/learning-path/quiz/1/result");
  assert.equal(p.stats.xp, 40);
  assert.equal(p.stats.activityHistory.at(-1).studySeconds, 123);
  assert.equal(s.quizResults[1].answers[1], "B");
  assert.ok(p.dailyQuests.find((q) => q.type === "quiz").done);
});
