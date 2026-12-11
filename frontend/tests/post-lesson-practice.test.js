import assert from "node:assert/strict";
import test from "node:test";
import { getPostLessonPractice } from "../src/data/postLessonPractice.js";

test("Lesson 1 generates 10 exercises mixing all 5 question types including sign_math_choice with visual hint", () => {
  const suite = getPostLessonPractice({ id: 1, title: "Bảng chữ & Số" }, "Linh");
  assert.equal(suite.exercises.length, 10);
  assert.ok(suite.exercises.every((ex) => Boolean(ex.hint)));

  const types = new Set(suite.exercises.map((ex) => ex.type));
  assert.ok(types.has("sign_math_choice"));
  assert.ok(types.has("match_pairs"));
  assert.ok(types.has("video_fill_blank"));
  assert.ok(types.has("reverse_video_fill_blank"));
  assert.ok(types.has("order_sentence"));

  const subtract = suite.exercises.find((ex) => ex.id === "l1-q2");
  assert.equal(subtract?.visualHint?.type, "subtract_circles");
  assert.equal(subtract?.visualHint?.total, 7);
  assert.equal(subtract?.visualHint?.remove, 2);
});

test("Lesson 2 generates 10 exercises mixing video_fill_blank, match_pairs, reverse_video_fill_blank, and order_sentence", () => {
  const suite = getPostLessonPractice({ id: 2, title: "Chào hỏi cơ bản" }, "Linh");
  assert.equal(suite.exercises.length, 10);
  const types = new Set(suite.exercises.map((ex) => ex.type));
  assert.ok(types.has("video_fill_blank"));
  assert.ok(types.has("match_pairs"));
  assert.ok(types.has("reverse_video_fill_blank"));
  assert.ok(types.has("order_sentence"));

  const reverse = suite.exercises.find((ex) => ex.id === "l2-q7");
  assert.equal(reverse?.correctOptionId, "khoe-khong");
});

test("Lesson 3 generates 10 exercises mixing match_pairs, video_fill_blank, reverse_video_fill_blank, and order_sentence with user name", () => {
  const suite = getPostLessonPractice({ id: 3, title: "Thành viên gia đình" }, "Khánh");
  assert.equal(suite.exercises.length, 10);
  const types = new Set(suite.exercises.map((ex) => ex.type));
  assert.ok(types.has("match_pairs"));
  assert.ok(types.has("video_fill_blank"));
  assert.ok(types.has("reverse_video_fill_blank"));
  assert.ok(types.has("order_sentence"));

  const nameSentence = suite.exercises.find(
    (ex) => ex.type === "order_sentence" && ex.targetSentence.includes("Khánh"),
  );
  assert.ok(nameSentence);
});

test("All 30 lessons in the system generate 10 mixed-type exercises", () => {
  const allLessons = [
    { id: 4, title: "Màu sắc & Hình dạng" },
    { id: 5, title: "Hoạt động hằng ngày" },
    { id: 6, title: "Biểu cảm cảm xúc" },
    ...[
      "Trường học",
      "Công việc",
      "Du lịch",
      "Ăn uống",
      "Mua sắm",
      "Thời tiết",
      "Sức khỏe",
      "Văn hóa",
    ].flatMap((topic, idx) =>
      [1, 2, 3].map((part) => ({
        id: 7 + idx * 3 + (part - 1),
        title: `${topic} · Bài ${part}`,
      })),
    ),
  ];

  assert.equal(allLessons.length, 27);
  for (const lesson of allLessons) {
    const suite = getPostLessonPractice(lesson, "An");
    assert.equal(suite.exercises.length, 10, `Lesson ${lesson.id} (${lesson.title}) should have 10 exercises`);
    assert.ok(suite.exercises.every((ex) => Boolean(ex.hint)), `Lesson ${lesson.id} missing hints`);
    const types = new Set(suite.exercises.map((e) => e.type));
    assert.ok(types.has("match_pairs"));
    assert.ok(types.has("video_fill_blank"));
    assert.ok(types.has("reverse_video_fill_blank"));
    assert.ok(types.has("order_sentence"));
  }
});
