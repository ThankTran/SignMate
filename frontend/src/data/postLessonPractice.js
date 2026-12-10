import vocabulary from "./theoryVocabularyMap.json" with { type: "json" };
import { groupsFor } from "../utils/theoryVocabulary.js";

const TERM_LOOKUP = (() => {
  const map = new Map();
  for (const levels of Object.values(vocabulary.topics || {})) {
    for (const terms of Object.values(levels || {})) {
      for (const item of terms) {
        const key = String(item.term || "").trim().toLowerCase();
        if (key && !map.has(key)) {
          map.set(key, item);
        }
      }
    }
  }
  return map;
})();

const SIGN_CUES = {
  "số 2": { badge: "2", hint: "Giơ 2 ngón tay" },
  "số 3": { badge: "3", hint: "Giơ 3 ngón tay" },
  "số 4": { badge: "4", hint: "Giơ 4 ngón tay" },
  "số 5": { badge: "5", hint: "Xòe 5 ngón tay" },
  "số 6": { badge: "6", hint: "Ký hiệu số 6 chuẩn VSL" },
  "số 7": { badge: "7", hint: "Ký hiệu số 7 chuẩn VSL" },
  "số 8": { badge: "8", hint: "Ký hiệu số 8 chuẩn VSL" },
  "số 9": { badge: "9", hint: "Ký hiệu số 9 chuẩn VSL" },
  "xin chào": { badge: "👋", hint: "Đưa bàn tay mở từ trán ra trước" },
  "cảm ơn": { badge: "🙏", hint: "Bàn tay phẳng từ cằm đưa ra trước" },
  "xin lỗi": { badge: "🙇", hint: "Bàn tay vòng nhẹ trước ngực" },
  "tạm biệt": { badge: "✋", hint: "Vẫy bàn tay mở" },
  "bạn khỏe không?": { badge: "💬", hint: "Chỉ đối diện → khỏe → nhướng mày hỏi" },
  ba: { badge: "👨", hint: "Ký hiệu vùng cằm/miệng" },
  mẹ: { badge: "👩", hint: "Ký hiệu vùng má/miệng" },
  anh: { badge: "🧑", hint: "Ký hiệu người lớn hơn (nam)" },
  em: { badge: "🧒", hint: "Tay đặt ở tầm thấp" },
  ông: { badge: "👴", hint: "Người lớn tuổi + nam" },
  bà: { badge: "👵", hint: "Người lớn tuổi + nữ" },
  "gia đình": { badge: "👨‍👩‍👧‍👦", hint: "Hai tay vẽ vòng tròn một nhà" },
  tôi: { badge: "👆", hint: "Chỉ vào bản thân" },
  tên: { badge: "🏷️", hint: "Ký hiệu 'tên'" },
  là: { badge: "🔗", hint: "Từ nối định danh" },
  có: { badge: "✨", hint: "Ký hiệu sở hữu 'có'" },
};

const TERM_ALIASES = {
  ba: "bố/cha",
  anh: "anh trai",
  em: "em trai",
  ông: "ông nội",
};

export function resolveSignMedia(term, override = {}) {
  const clean = String(term || "").trim();
  const normalized = clean.toLowerCase();
  const lookupKey = normalized.replace(/^số\s+/, "");
  const aliasKey = TERM_ALIASES[normalized];
  const entry =
    TERM_LOOKUP.get(normalized) ||
    TERM_LOOKUP.get(lookupKey) ||
    (aliasKey ? TERM_LOOKUP.get(aliasKey) : undefined);
  const cue = SIGN_CUES[normalized] || SIGN_CUES[lookupKey] || {};

  return {
    term: clean,
    videoLabel: override.videoLabel || entry?.videoLabel || null,
    videoUrl: override.videoUrl || null,
    fallbackVideoUrl: entry?.filename ? `/videos/vsl/${entry.filename}` : null,
    badge: override.badge || cue.badge || clean.slice(0, 2).toUpperCase(),
    cue: override.cue || cue.hint || `Ký hiệu "${clean}"`,
    emoji: override.emoji || cue.badge || null,
  };
}

function shuffleList(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function mixExercises(exercises) {
  const prepared = shuffleList(exercises).map((ex) =>
    Array.isArray(ex.options) ? { ...ex, options: shuffleList(ex.options) } : ex,
  );

  // Arrange so consecutive questions avoid having the same type when possible
  const result = [];
  const remaining = [...prepared];
  while (remaining.length > 0) {
    const lastType = result[result.length - 1]?.type;
    const idx = remaining.findIndex((item) => item.type !== lastType);
    const pickIdx = idx >= 0 ? idx : 0;
    result.push(remaining.splice(pickIdx, 1)[0]);
  }
  return result;
}

function buildLesson1Suite() {
  return {
    lessonId: 1,
    badge: "LUYỆN TẬP NÂNG CAO · BÀI 1",
    title: "Kiểm tra tổng hợp: Bảng chữ cái & Số",
    subtitle:
      "10 câu trộn cả 5 dạng (phép tính ký hiệu, nối cặp, điền khuyết video, đảo chiều và sắp xếp chuỗi). Sai có thể thử lại ngay!",
    exercises: mixExercises([
      {
        id: "l1-q1",
        type: "sign_math_choice",
        category: "Phép tính ký hiệu · Cộng",
        prompt: "Thực hiện phép cộng bằng ký hiệu dưới đây:",
        expression: [
          { kind: "sign", ...resolveSignMedia("Số 2") },
          { kind: "operator", value: "+" },
          { kind: "sign", ...resolveSignMedia("Số 3") },
          { kind: "operator", value: "=" },
          { kind: "unknown", value: "?" },
        ],
        options: [
          { id: "a", label: "Số 4", ...resolveSignMedia("Số 4") },
          { id: "b", label: "Số 5", ...resolveSignMedia("Số 5") },
          { id: "c", label: "Số 6", ...resolveSignMedia("Số 6") },
        ],
        correctOptionId: "b",
        hint: "Xem lại số 4–6: 2 ngón cộng thêm 3 ngón bằng 5 ngón.",
      },
      {
        id: "l1-q2",
        type: "sign_math_choice",
        category: "Phép tính ký hiệu · Trừ",
        prompt: "Thực hiện phép trừ bằng ký hiệu:",
        expression: [
          { kind: "sign", ...resolveSignMedia("Số 7") },
          { kind: "operator", value: "−" },
          { kind: "sign", ...resolveSignMedia("Số 2") },
          { kind: "operator", value: "=" },
          { kind: "unknown", value: "?" },
        ],
        options: [
          { id: "a", label: "Số 4", ...resolveSignMedia("Số 4") },
          { id: "b", label: "Số 5", ...resolveSignMedia("Số 5") },
          { id: "c", label: "Số 6", ...resolveSignMedia("Số 6") },
        ],
        correctOptionId: "b",
        hint: "Có 7 hình tròn, gạch bỏ 2 hình tròn thì còn lại 5.",
        visualHint: { type: "subtract_circles", total: 7, remove: 2 },
      },
      {
        id: "l1-q3",
        type: "sign_math_choice",
        category: "Tìm số thiếu",
        prompt: "Tìm ký hiệu số còn thiếu trong phép tính:",
        expression: [
          { kind: "sign", ...resolveSignMedia("Số 3") },
          { kind: "operator", value: "+" },
          { kind: "unknown", value: "?" },
          { kind: "operator", value: "=" },
          { kind: "sign", ...resolveSignMedia("Số 9") },
        ],
        options: [
          { id: "a", label: "Số 5", ...resolveSignMedia("Số 5") },
          { id: "b", label: "Số 6", ...resolveSignMedia("Số 6") },
          { id: "c", label: "Số 7", ...resolveSignMedia("Số 7") },
        ],
        correctOptionId: "b",
        hint: "Đếm tiếp từ 3 đến 9: 4, 5, 6, 7, 8, 9 (cần thêm 6).",
      },
      {
        id: "l1-q4",
        type: "sign_math_choice",
        category: "Phép tính hình ảnh",
        prompt: "Đếm tổng số táo và chọn video ký hiệu số đúng:",
        expression: [
          { kind: "emoji_group", value: "🍎🍎🍎🍎", label: "4 quả táo" },
          { kind: "operator", value: "+" },
          { kind: "emoji_group", value: "🍎🍎🍎", label: "3 quả táo" },
          { kind: "operator", value: "=" },
          { kind: "unknown", value: "?" },
        ],
        options: [
          { id: "a", label: "Số 7", ...resolveSignMedia("Số 7") },
          { id: "b", label: "Số 6", ...resolveSignMedia("Số 6") },
          { id: "c", label: "Số 8", ...resolveSignMedia("Số 8") },
        ],
        correctOptionId: "a",
        hint: "Đếm tổng số táo: 4 quả bên trái + 3 quả bên phải = 7 quả.",
      },
      {
        id: "l1-q5",
        type: "match_pairs",
        category: "Nối cặp (Video – Số)",
        prompt: "Nối 4 video ký hiệu số bên trái với giá trị đúng bên phải:",
        pairs: [
          { id: "s2", left: { ...resolveSignMedia("Số 2") }, right: { label: "Số 2" } },
          { id: "s4", left: { ...resolveSignMedia("Số 4") }, right: { label: "Số 4" } },
          { id: "s6", left: { ...resolveSignMedia("Số 6") }, right: { label: "Số 6" } },
          { id: "s8", left: { ...resolveSignMedia("Số 8") }, right: { label: "Số 8" } },
        ],
        hint: "Quan sát số ngón tay giơ lên và quy ước ký hiệu các số từ 6–9 trong VSL.",
      },
      {
        id: "l1-q6",
        type: "match_pairs",
        category: "Nối cặp (Video – Chữ cái)",
        prompt: "Nối 4 video chữ cái bên trái với chữ cái tương ứng bên phải:",
        pairs: [
          { id: "la", left: { ...resolveSignMedia("A") }, right: { label: "Chữ A" } },
          { id: "lb", left: { ...resolveSignMedia("B") }, right: { label: "Chữ B" } },
          { id: "lc", left: { ...resolveSignMedia("C") }, right: { label: "Chữ C" } },
          { id: "ld", left: { ...resolveSignMedia("D") }, right: { label: "Chữ D" } },
        ],
        hint: "Quan sát khẩu hình tay: C cong hình chữ C, B khép 4 ngón thẳng đứng.",
      },
      {
        id: "l1-q7",
        type: "video_fill_blank",
        category: "Điền khuyết bằng video",
        prompt: "Chọn hoặc kéo video ký hiệu số phù hợp thả vào chỗ trống:",
        sentenceBefore: "Nhóm học của em có",
        sentenceAfter: "thành viên.",
        hintWord: "(5)",
        options: [
          { id: "s4", label: "Số 4", ...resolveSignMedia("Số 4") },
          { id: "s5", label: "Số 5", ...resolveSignMedia("Số 5") },
          { id: "s6", label: "Số 6", ...resolveSignMedia("Số 6") },
        ],
        correctOptionId: "s5",
        hint: "Xòe cả 5 ngón tay để biểu diễn ký hiệu Số 5.",
      },
      {
        id: "l1-q8",
        type: "video_fill_blank",
        category: "Điền khuyết chữ cái",
        prompt: "Chọn hoặc kéo video ký hiệu chữ cái đứng đầu bảng chữ cái:",
        sentenceBefore: "Chữ cái đầu tiên trong bảng chữ cái tiếng Việt là",
        sentenceAfter: ".",
        hintWord: "(A)",
        options: [
          { id: "la", label: "A", ...resolveSignMedia("A") },
          { id: "lb", label: "B", ...resolveSignMedia("B") },
          { id: "lc", label: "C", ...resolveSignMedia("C") },
        ],
        correctOptionId: "la",
        hint: "Hãy chọn ký hiệu nắm tay đặt ngón cái bên cạnh của chữ A.",
      },
      {
        id: "l1-q9",
        type: "reverse_video_fill_blank",
        category: "Đảo chiều (Video → Chữ)",
        prompt: "Xem video ký hiệu dưới đây và chọn số đúng điền vào câu:",
        media: resolveSignMedia("Số 9"),
        sentenceBefore: "Ký hiệu trong video biểu diễn",
        sentenceAfter: ".",
        options: [
          { id: "s7", label: "Số 7" },
          { id: "s8", label: "Số 8" },
          { id: "s9", label: "Số 9" },
        ],
        correctOptionId: "s9",
        hint: "Đây là ký hiệu chuẩn VSL cho Số 9.",
      },
      {
        id: "l1-q10",
        type: "order_sentence",
        category: "Sắp xếp chuỗi ký hiệu",
        prompt: 'Sắp xếp 4 thẻ ký hiệu số theo thứ tự tăng dần: "Số 2 → Số 4 → Số 6 → Số 8"',
        targetSentence: "Số 2 - Số 4 - Số 6 - Số 8",
        tokens: [
          { id: "s2", label: "Số 2", ...resolveSignMedia("Số 2") },
          { id: "s4", label: "Số 4", ...resolveSignMedia("Số 4") },
          { id: "s6", label: "Số 6", ...resolveSignMedia("Số 6") },
          { id: "s8", label: "Số 8", ...resolveSignMedia("Số 8") },
        ],
        correctOrder: ["s2", "s4", "s6", "s8"],
        hint: "Xếp các số chẵn từ nhỏ đến lớn: 2 → 4 → 6 → 8.",
      },
    ]),
  };
}

function buildLesson2Suite() {
  return {
    lessonId: 2,
    badge: "LUYỆN TẬP NÂNG CAO · BÀI 2",
    title: "Kiểm tra tổng hợp: Chào hỏi cơ bản",
    subtitle:
      "10 câu trộn điền khuyết video, nối cặp, đảo chiều và sắp xếp hội thoại. Sai có thể thử lại ngay!",
    exercises: mixExercises([
      {
        id: "l2-q1",
        type: "video_fill_blank",
        category: "Điền video",
        prompt: "Chọn hoặc kéo video ký hiệu thả vào chỗ trống:",
        sentenceBefore: "Sáng nay gặp cô giáo, em nói",
        sentenceAfter: ".",
        options: [
          { id: "xin-chao", label: "Xin chào", ...resolveSignMedia("Xin chào") },
          { id: "tam-biet", label: "Tạm biệt", ...resolveSignMedia("Tạm biệt") },
          { id: "cam-on", label: "Cảm ơn", ...resolveSignMedia("Cảm ơn") },
        ],
        correctOptionId: "xin-chao",
        hint: "Khi mới gặp cô giáo vào buổi sáng, mình dùng ký hiệu chào hỏi: đưa bàn tay mở từ trán ra trước.",
      },
      {
        id: "l2-q2",
        type: "video_fill_blank",
        category: "Điền video",
        prompt: "Chọn hoặc kéo video ký hiệu thả vào chỗ trống:",
        sentenceBefore: "Bạn cho em mượn bút, em nói",
        sentenceAfter: ".",
        options: [
          { id: "cam-on", label: "Cảm ơn", ...resolveSignMedia("Cảm ơn") },
          { id: "xin-loi", label: "Xin lỗi", ...resolveSignMedia("Xin lỗi") },
          { id: "xin-chao", label: "Xin chào", ...resolveSignMedia("Xin chào") },
        ],
        correctOptionId: "cam-on",
        hint: "Khi nhận được sự giúp đỡ từ bạn, hãy dùng ký hiệu 'Cảm ơn' (bàn tay phẳng từ cằm đưa ra trước).",
      },
      {
        id: "l2-q3",
        type: "video_fill_blank",
        category: "Điền video",
        prompt: "Chọn hoặc kéo video ký hiệu thả vào chỗ trống:",
        sentenceBefore: "Em đi nhầm lớp, em nói",
        sentenceAfter: ".",
        options: [
          { id: "xin-loi", label: "Xin lỗi", ...resolveSignMedia("Xin lỗi") },
          { id: "cam-on", label: "Cảm ơn", ...resolveSignMedia("Cảm ơn") },
          { id: "tam-biet", label: "Tạm biệt", ...resolveSignMedia("Tạm biệt") },
        ],
        correctOptionId: "xin-loi",
        hint: "Khi mắc lỗi nhỏ như vào nhầm lớp, hãy dùng ký hiệu 'Xin lỗi' (xoa nhẹ trước ngực).",
      },
      {
        id: "l2-q4",
        type: "video_fill_blank",
        category: "Điền video",
        prompt: "Chọn hoặc kéo video ký hiệu thả vào chỗ trống:",
        sentenceBefore: "Tan học rồi, em nói",
        sentenceAfter: "với bạn.",
        options: [
          { id: "tam-biet", label: "Tạm biệt", ...resolveSignMedia("Tạm biệt") },
          { id: "xin-chao", label: "Xin chào", ...resolveSignMedia("Xin chào") },
          { id: "xin-loi", label: "Xin lỗi", ...resolveSignMedia("Xin lỗi") },
        ],
        correctOptionId: "tam-biet",
        hint: "Lúc ra về sau giờ học, mình vẫy bàn tay mở để nói 'Tạm biệt'.",
      },
      {
        id: "l2-q5",
        type: "match_pairs",
        category: "Nối cặp (Video – Chữ)",
        prompt: "Nối 4 video chào hỏi bên trái với câu giao tiếp tương ứng bên phải:",
        pairs: [
          { id: "xin-chao", left: { ...resolveSignMedia("Xin chào") }, right: { label: "Xin chào" } },
          { id: "cam-on", left: { ...resolveSignMedia("Cảm ơn") }, right: { label: "Cảm ơn" } },
          { id: "xin-loi", left: { ...resolveSignMedia("Xin lỗi") }, right: { label: "Xin lỗi" } },
          { id: "tam-biet", left: { ...resolveSignMedia("Tạm biệt") }, right: { label: "Tạm biệt" } },
        ],
        hint: "Chú ý vị trí tay: trán (Xin chào), cằm (Cảm ơn), ngực (Xin lỗi), vẫy tay (Tạm biệt).",
      },
      {
        id: "l2-q6",
        type: "match_pairs",
        category: "Nối cặp (Giao tiếp lịch sự)",
        prompt: "Nối 4 video phép lịch sự bên trái với từ tương ứng bên phải:",
        pairs: [
          { id: "le-phep", left: { ...resolveSignMedia("Lễ phép") }, right: { label: "Lễ phép" } },
          { id: "thong-cam", left: { ...resolveSignMedia("Thông cảm") }, right: { label: "Thông cảm" } },
          { id: "xin-moi", left: { ...resolveSignMedia("Xin mời") }, right: { label: "Xin mời" } },
          { id: "tan-thanh", left: { ...resolveSignMedia("Tán thành") }, right: { label: "Tán thành" } },
        ],
        hint: "Quan sát kỹ cử chỉ bàn tay mở khi mời, hoặc gật đầu đồng tình khi tán thành.",
      },
      {
        id: "l2-q7",
        type: "reverse_video_fill_blank",
        category: "Đảo chiều (Video → Chữ)",
        prompt: "Xem video ký hiệu dưới đây và chọn cụm từ đúng điền vào chỗ trống:",
        media: resolveSignMedia("Bạn khỏe không?"),
        sentenceBefore: "Bạn",
        sentenceAfter: "?",
        options: [
          { id: "khoe-khong", label: "khỏe không" },
          { id: "ten-la-gi", label: "tên là gì" },
          { id: "o-dau", label: "ở đâu" },
        ],
        correctOptionId: "khoe-khong",
        hint: "Chú ý nét mặt hỏi (nhướng mày) kết hợp ký hiệu 'khỏe' ở cuối câu.",
      },
      {
        id: "l2-q8",
        type: "reverse_video_fill_blank",
        category: "Đảo chiều (Video → Chữ)",
        prompt: "Xem video và chọn từ đúng điền vào lời chào ra về:",
        media: resolveSignMedia("Tạm biệt"),
        sentenceBefore: "Hẹn gặp lại ngày mai,",
        sentenceAfter: "!",
        options: [
          { id: "tam-biet", label: "Tạm biệt" },
          { id: "xin-chao", label: "Xin chào" },
          { id: "xin-moi", label: "Xin mời" },
        ],
        correctOptionId: "tam-biet",
        hint: "Động tác vẫy tay mở nhẹ nhàng hướng về người đối diện nghĩa là 'Tạm biệt'.",
      },
      {
        id: "l2-q9",
        type: "order_sentence",
        category: "Sắp xếp hội thoại",
        prompt: 'Sắp xếp 3 thẻ ký hiệu theo trình tự chào hỏi: "Xin chào - Bạn khỏe không? - Cảm ơn"',
        targetSentence: "Xin chào - Bạn khỏe không? - Cảm ơn",
        tokens: [
          { id: "xin-chao", label: "Xin chào", ...resolveSignMedia("Xin chào") },
          { id: "khoe", label: "Bạn khỏe không?", ...resolveSignMedia("Bạn khỏe không?") },
          { id: "cam-on", label: "Cảm ơn", ...resolveSignMedia("Cảm ơn") },
        ],
        correctOrder: ["xin-chao", "khoe", "cam-on"],
        hint: "Bắt đầu bằng lời chào (Xin chào) → hỏi thăm (Bạn khỏe không?) → đáp lại lịch sự (Cảm ơn).",
      },
      {
        id: "l2-q10",
        type: "order_sentence",
        category: "Sắp xếp hội thoại",
        prompt: 'Sắp xếp 3 thẻ ký hiệu theo trình tự: "Xin lỗi - Thông cảm - Tạm biệt"',
        targetSentence: "Xin lỗi - Thông cảm - Tạm biệt",
        tokens: [
          { id: "xin-loi", label: "Xin lỗi", ...resolveSignMedia("Xin lỗi") },
          { id: "thong-cam", label: "Thông cảm", ...resolveSignMedia("Thông cảm") },
          { id: "tam-biet", label: "Tạm biệt", ...resolveSignMedia("Tạm biệt") },
        ],
        correctOrder: ["xin-loi", "thong-cam", "tam-biet"],
        hint: "Nói lời xin lỗi trước, tiếp theo là thông cảm và kết thúc bằng tạm biệt.",
      },
    ]),
  };
}

function buildLesson3Suite(userName) {
  const displayName = userName?.trim() || "Minh";

  return {
    lessonId: 3,
    badge: "LUYỆN TẬP NÂNG CAO · BÀI 3",
    title: "Kiểm tra tổng hợp: Thành viên gia đình",
    subtitle:
      "10 câu trộn nối cặp video–chữ/hình, điền khuyết, đảo chiều và sắp xếp câu hoàn chỉnh.",
    exercises: mixExercises([
      {
        id: "l3-q1",
        type: "match_pairs",
        category: "Nối cặp (Video – Chữ)",
        prompt: "Nối 4 video ký hiệu bên trái với 4 từ tiếng Việt tương ứng bên phải:",
        pairs: [
          { id: "ba", left: { ...resolveSignMedia("Ba") }, right: { label: "Ba" } },
          { id: "me", left: { ...resolveSignMedia("Mẹ") }, right: { label: "Mẹ" } },
          { id: "anh", left: { ...resolveSignMedia("Anh") }, right: { label: "Anh" } },
          { id: "em", left: { ...resolveSignMedia("Em") }, right: { label: "Em" } },
        ],
        hint: "Nhớ mẹo phân biệt vị trí: 'Ba' ở vùng cằm, 'Mẹ' ở vùng má, 'Em' đặt tay ở tầm thấp hơn.",
      },
      {
        id: "l3-q2",
        type: "match_pairs",
        category: "Nối cặp (Video – Hình)",
        prompt: "Nối 3 video ký hiệu bên trái với 3 hình minh họa phù hợp:",
        pairs: [
          {
            id: "ong",
            left: { ...resolveSignMedia("Ông") },
            right: { label: "Ông già", emoji: "👴" },
          },
          {
            id: "ba-noi",
            left: { ...resolveSignMedia("Bà") },
            right: { label: "Bà già", emoji: "👵" },
          },
          {
            id: "gia-dinh",
            left: { ...resolveSignMedia("Gia đình") },
            right: { label: "Cả nhà", emoji: "👨‍👩‍👧‍👦" },
          },
        ],
        hint: "'Gia đình' là động tác hai tay vẽ vòng tròn ôm cả nhà; 'Ông/Bà' thêm nét lớn tuổi + giới tính.",
      },
      {
        id: "l3-q3",
        type: "match_pairs",
        category: "Nối cặp (Mở rộng gia đình)",
        prompt: "Nối 4 video ký hiệu người thân bên trái với từ tương ứng bên phải:",
        pairs: [
          { id: "bo-me", left: { ...resolveSignMedia("Bố mẹ") }, right: { label: "Bố mẹ" } },
          { id: "con-trai", left: { ...resolveSignMedia("Con trai") }, right: { label: "Con trai" } },
          { id: "con-gai", left: { ...resolveSignMedia("Con gái") }, right: { label: "Con gái" } },
          { id: "em-ut", left: { ...resolveSignMedia("Em út") }, right: { label: "Em út" } },
        ],
        hint: "Chú ý kết hợp ký hiệu giới tính (nam/nữ) hoặc vị trí nhỏ tuổi hơn cho 'Em út'.",
      },
      {
        id: "l3-q4",
        type: "video_fill_blank",
        category: "Điền khuyết bằng video",
        prompt: "Chọn hoặc kéo video ký hiệu thả vào ô trống:",
        sentenceBefore: "",
        sentenceAfter: "nấu cơm cho cả nhà.",
        options: [
          { id: "me", label: "Mẹ", ...resolveSignMedia("Mẹ") },
          { id: "ba", label: "Ba", ...resolveSignMedia("Ba") },
          { id: "em", label: "Em", ...resolveSignMedia("Em") },
        ],
        correctOptionId: "me",
        hint: "Hãy chọn video ký hiệu 'Mẹ' (vị trí vùng má/miệng).",
      },
      {
        id: "l3-q5",
        type: "video_fill_blank",
        category: "Điền khuyết bằng video",
        prompt: "Chọn hoặc kéo video ký hiệu phù hợp thả vào chỗ trống:",
        sentenceBefore: "Cuối tuần, cả",
        sentenceAfter: "em đi thăm quê.",
        options: [
          { id: "gia-dinh", label: "Gia đình", ...resolveSignMedia("Gia đình") },
          { id: "anh", label: "Anh", ...resolveSignMedia("Anh") },
          { id: "ba", label: "Ba", ...resolveSignMedia("Ba") },
        ],
        correctOptionId: "gia-dinh",
        hint: "Ký hiệu hai tay vẽ vòng tròn ôm trọn mọi người thể hiện 'Gia đình'.",
      },
      {
        id: "l3-q6",
        type: "video_fill_blank",
        category: "Điền khuyết bằng video",
        prompt: "Chọn hoặc kéo video ký hiệu phù hợp thả vào chỗ trống:",
        sentenceBefore: "",
        sentenceAfter: "là người lớn tuổi đáng kính trong nhà.",
        hintWord: "(Ông)",
        options: [
          { id: "ong", label: "Ông", ...resolveSignMedia("Ông") },
          { id: "em", label: "Em", ...resolveSignMedia("Em") },
          { id: "anh", label: "Anh", ...resolveSignMedia("Anh") },
        ],
        correctOptionId: "ong",
        hint: "Chọn ký hiệu 'Ông' có nét biểu thị người lớn tuổi và giới tính nam.",
      },
      {
        id: "l3-q7",
        type: "reverse_video_fill_blank",
        category: "Đảo chiều (Video → Chữ)",
        prompt: "Xem video ký hiệu dưới đây và chọn từ đúng điền vào câu:",
        media: resolveSignMedia("Gia đình"),
        sentenceBefore: "Ký hiệu hai tay vẽ vòng tròn chỉ",
        sentenceAfter: ".",
        options: [
          { id: "gia-dinh", label: "Gia đình" },
          { id: "ong", label: "Ông" },
          { id: "em", label: "Em" },
        ],
        correctOptionId: "gia-dinh",
        hint: "Hai tay vẽ vòng tròn ôm trọn các thành viên thể hiện 'Gia đình'.",
      },
      {
        id: "l3-q8",
        type: "reverse_video_fill_blank",
        category: "Đảo chiều (Video → Chữ)",
        prompt: "Xem video ký hiệu và chọn đúng thành viên gia đình:",
        media: resolveSignMedia("Mẹ"),
        sentenceBefore: "Người trong ký hiệu video là",
        sentenceAfter: ".",
        options: [
          { id: "me", label: "Mẹ" },
          { id: "ba", label: "Ba" },
          { id: "anh", label: "Anh" },
        ],
        correctOptionId: "me",
        hint: "Vị trí tay đặt ở vùng má/miệng biểu thị 'Mẹ'.",
      },
      {
        id: "l3-q9",
        type: "order_sentence",
        category: "Sắp xếp câu",
        prompt: `Sắp xếp 4 thẻ ký hiệu thành câu: "Tôi - tên - là - ${displayName}"`,
        targetSentence: `Tôi - tên - là - ${displayName}`,
        tokens: [
          { id: "toi", label: "Tôi", ...resolveSignMedia("Tôi") },
          { id: "ten", label: "tên", ...resolveSignMedia("Tên") },
          { id: "la", label: "là", ...resolveSignMedia("là") },
          {
            id: "name",
            label: displayName,
            ...resolveSignMedia(displayName, { badge: displayName.slice(0, 2).toUpperCase(), cue: `Đánh vần tên "${displayName}"` }),
          },
        ],
        correctOrder: ["toi", "ten", "la", "name"],
        hint: `Thứ tự giới thiệu tên trong VSL: Chỉ vào mình (Tôi) → Tên → Là → ${displayName}.`,
      },
      {
        id: "l3-q10",
        type: "order_sentence",
        category: "Sắp xếp câu",
        prompt: 'Sắp xếp 4 thẻ ký hiệu thành câu: "Gia đình - tôi - có - mẹ"',
        targetSentence: "Gia đình - tôi - có - mẹ",
        tokens: [
          { id: "gia-dinh", label: "Gia đình", ...resolveSignMedia("Gia đình") },
          { id: "toi", label: "tôi", ...resolveSignMedia("Tôi") },
          { id: "co", label: "có", ...resolveSignMedia("có") },
          { id: "me", label: "mẹ", ...resolveSignMedia("Mẹ") },
        ],
        correctOrder: ["gia-dinh", "toi", "co", "me"],
        hint: "Bắt đầu bằng chủ ngữ 'Gia đình' → 'tôi' → động từ 'có' → 'mẹ'.",
      },
    ]),
  };
}

const TOPIC_CONTEXTS = [
  {
    match: /màu sắc|hình dạng/i,
    fillBefore: "Khi mô tả bức tranh, em dùng ký hiệu",
    fillAfter: "để chỉ đặc điểm nổi bật.",
    revBefore: "Ký hiệu trong video miêu tả",
    revAfter: "trong mỹ thuật.",
  },
  {
    match: /hoạt động/i,
    fillBefore: "Mỗi ngày ở nhà, em thường thực hiện",
    fillAfter: "cùng gia đình.",
    revBefore: "Động tác trong video diễn tả hoạt động",
    revAfter: ".",
  },
  {
    match: /biểu cảm|cảm xúc/i,
    fillBefore: "Gương mặt và bàn tay đang thể hiện trạng thái",
    fillAfter: "rất rõ ràng.",
    revBefore: "Sắc thái biểu cảm trong video là",
    revAfter: ".",
  },
  {
    match: /trường học/i,
    fillBefore: "Ở lớp học hôm nay, chúng ta luyện ký hiệu",
    fillAfter: ".",
    revBefore: "Từ vựng chủ đề trường học trong video là",
    revAfter: ".",
  },
  {
    match: /công việc/i,
    fillBefore: "Trong môi trường văn phòng, ký hiệu",
    fillAfter: "được dùng rất thường xuyên.",
    revBefore: "Ký hiệu giao tiếp công việc trong video là",
    revAfter: ".",
  },
  {
    match: /du lịch/i,
    fillBefore: "Khi đi tham quan và di chuyển, bạn cần biết ký hiệu",
    fillAfter: ".",
    revBefore: "Từ vựng chủ đề du lịch trong video là",
    revAfter: ".",
  },
  {
    match: /ăn uống/i,
    fillBefore: "Trong bữa ăn hằng ngày, ký hiệu",
    fillAfter: "giúp gọi món nhanh chóng.",
    revBefore: "Món hoặc đồ dùng ăn uống trong video là",
    revAfter: ".",
  },
  {
    match: /mua sắm/i,
    fillBefore: "Khi đi chợ hoặc cửa hàng, người mua thường dùng ký hiệu",
    fillAfter: ".",
    revBefore: "Từ vựng mua sắm trong video có nghĩa là",
    revAfter: ".",
  },
  {
    match: /thời tiết/i,
    fillBefore: "Dự báo hôm nay nhắc đến hiện tượng",
    fillAfter: ".",
    revBefore: "Ký hiệu thời tiết trong video diễn tả",
    revAfter: ".",
  },
  {
    match: /sức khỏe/i,
    fillBefore: "Khi trao đổi với bác sĩ về cơ thể, ta dùng ký hiệu",
    fillAfter: ".",
    revBefore: "Thuật ngữ sức khỏe trong video là",
    revAfter: ".",
  },
  {
    match: /văn hóa/i,
    fillBefore: "Trong chủ đề truyền thống Việt Nam, ký hiệu",
    fillAfter: "mang ý nghĩa đặc trưng.",
    revBefore: "Từ vựng văn hóa trong video là",
    revAfter: ".",
  },
];

function getTopicContext(title = "") {
  return (
    TOPIC_CONTEXTS.find((item) => item.match.test(title)) || {
      fillBefore: "Trong bài hôm nay, ký hiệu để diễn đạt",
      fillAfter: "là lựa chọn chính xác.",
      revBefore: "Ký hiệu trong video có nghĩa là",
      revAfter: ".",
    }
  );
}

function buildFlexibleSuite(lesson, userName) {
  const groups = groupsFor(lesson);
  const pool = groups.flatMap((g) => g.terms || []);
  const unique = [];
  const seen = new Set();

  for (const item of pool) {
    const key = String(item.term || "").trim();
    if (key && !seen.has(key.toLowerCase())) {
      seen.add(key.toLowerCase());
      unique.push(item);
    }
  }

  const fallbackTerms = [
    { term: "Xin chào" },
    { term: "Cảm ơn" },
    { term: "Gia đình" },
    { term: "Bạn" },
    { term: "Học" },
    { term: "Vui mừng" },
  ];
  while (unique.length < 12) {
    unique.push(fallbackTerms[unique.length % fallbackTerms.length]);
  }

  const t = unique.slice(0, 12).map((item) =>
    resolveSignMedia(item.term, {
      videoLabel: item.videoLabel || null,
      fallbackVideoUrl: item.filename ? `/videos/vsl/${item.filename}` : null,
    }),
  );
  const displayName = userName?.trim() || "An";
  const ctx = getTopicContext(lesson.title);

  return {
    lessonId: lesson.id,
    badge: `LUYỆN TẬP NÂNG CAO · BÀI ${lesson.id}`,
    title: `Kiểm tra tổng hợp · ${lesson.title}`,
    subtitle:
      "10 câu trộn nhiều dạng bài tương tác (nối cặp, điền video, đảo chiều, sắp xếp chuỗi) theo đúng từ vựng bài học.",
    exercises: mixExercises([
      {
        id: `l${lesson.id}-q1`,
        type: "match_pairs",
        category: "Nối cặp (Video – Chữ · Nhóm 1)",
        prompt: "Nối 4 video ký hiệu bên trái với từ tương ứng bên phải:",
        pairs: t.slice(0, 4).map((item, idx) => ({
          id: `p1-${idx}`,
          left: item,
          right: { label: item.term },
        })),
        hint: "Phát từng video để quan sát động tác tay và đối chiếu với từ vựng đã học.",
      },
      {
        id: `l${lesson.id}-q2`,
        type: "match_pairs",
        category: "Nối cặp (Video – Chữ · Nhóm 2)",
        prompt: "Tiếp tục nối 4 video ký hiệu tiếp theo với từ đúng:",
        pairs: t.slice(4, 8).map((item, idx) => ({
          id: `p2-${idx}`,
          left: item,
          right: { label: item.term },
        })),
        hint: "Chú ý vị trí tay bắt đầu và kết thúc của mỗi ký hiệu.",
      },
      {
        id: `l${lesson.id}-q3`,
        type: "match_pairs",
        category: "Nối cặp (Video – Chữ · Nhóm 3)",
        prompt: "Nối 4 cặp ký hiệu cuối cùng để ôn trọn bộ từ vựng:",
        pairs: t.slice(8, 12).map((item, idx) => ({
          id: `p3-${idx}`,
          left: item,
          right: { label: item.term },
        })),
        hint: "Nếu chưa chắc chắn, phát lại video từng thẻ để so sánh.",
      },
      {
        id: `l${lesson.id}-q4`,
        type: "video_fill_blank",
        category: "Điền khuyết bằng video",
        prompt: "Chọn hoặc kéo video ký hiệu phù hợp thả vào chỗ trống:",
        sentenceBefore: ctx.fillBefore,
        sentenceAfter: ctx.fillAfter,
        hintWord: `"${t[0].term}"`,
        options: [
          { id: "vf1-0", label: t[0].term, ...t[0] },
          { id: "vf1-1", label: t[1].term, ...t[1] },
          { id: "vf1-2", label: t[2].term, ...t[2] },
        ],
        correctOptionId: "vf1-0",
        hint: `Hãy chọn video ký hiệu thể hiện "${t[0].term}".`,
      },
      {
        id: `l${lesson.id}-q5`,
        type: "video_fill_blank",
        category: "Chọn ký hiệu theo ngữ cảnh",
        prompt: `Chọn hoặc kéo video tương ứng với từ "${t[4].term}":`,
        sentenceBefore: "Từ khóa cần diễn đạt:",
        sentenceAfter: "",
        hintWord: t[4].term,
        options: [
          { id: "vf2-0", label: t[3].term, ...t[3] },
          { id: "vf2-1", label: t[4].term, ...t[4] },
          { id: "vf2-2", label: t[5].term, ...t[5] },
        ],
        correctOptionId: "vf2-1",
        hint: `Hãy xem lại ký hiệu "${t[4].term}" trong phần lý thuyết nếu cần nhé!`,
      },
      {
        id: `l${lesson.id}-q6`,
        type: "video_fill_blank",
        category: "Điền khuyết nhanh",
        prompt: `Tìm video ký hiệu đúng cho "${t[8].term}":`,
        sentenceBefore: ctx.fillBefore,
        sentenceAfter: ctx.fillAfter,
        hintWord: `"${t[8].term}"`,
        options: [
          { id: "vf3-0", label: t[7].term, ...t[7] },
          { id: "vf3-1", label: t[8].term, ...t[8] },
          { id: "vf3-2", label: t[9].term, ...t[9] },
        ],
        correctOptionId: "vf3-1",
        hint: `Ký hiệu đúng là "${t[8].term}".`,
      },
      {
        id: `l${lesson.id}-q7`,
        type: "reverse_video_fill_blank",
        category: "Đảo chiều (Video → Chữ)",
        prompt: "Xem video ký hiệu dưới đây và chọn từ đúng điền vào câu:",
        media: t[1],
        sentenceBefore: ctx.revBefore,
        sentenceAfter: ctx.revAfter,
        options: [
          { id: "rev1-1", label: t[1].term },
          { id: "rev1-2", label: t[2].term },
          { id: "rev1-3", label: t[3].term },
        ],
        correctOptionId: "rev1-1",
        hint: `Quan sát lại động tác tay trong video — đây là ký hiệu "${t[1].term}".`,
      },
      {
        id: `l${lesson.id}-q8`,
        type: "reverse_video_fill_blank",
        category: "Đảo chiều (Video → Chữ)",
        prompt: "Xem kỹ video ký hiệu và chọn đáp án đúng:",
        media: t[6],
        sentenceBefore: ctx.revBefore,
        sentenceAfter: ctx.revAfter,
        options: [
          { id: "rev2-0", label: t[5].term },
          { id: "rev2-1", label: t[6].term },
          { id: "rev2-2", label: t[7].term },
        ],
        correctOptionId: "rev2-1",
        hint: `Ký hiệu trong video tương ứng với "${t[6].term}".`,
      },
      {
        id: `l${lesson.id}-q9`,
        type: "order_sentence",
        category: "Sắp xếp chuỗi ký hiệu",
        prompt: `Sắp xếp 3 thẻ ký hiệu theo thứ tự: "${displayName} - ${t[0].term} - ${t[1].term}"`,
        targetSentence: `${displayName} - ${t[0].term} - ${t[1].term}`,
        tokens: [
          { id: "tok1-0", label: displayName, ...resolveSignMedia(displayName) },
          { id: "tok1-1", label: t[0].term, ...t[0] },
          { id: "tok1-2", label: t[1].term, ...t[1] },
        ],
        correctOrder: ["tok1-0", "tok1-1", "tok1-2"],
        hint: `Xếp theo đúng thứ tự: ${displayName} → ${t[0].term} → ${t[1].term}.`,
      },
      {
        id: `l${lesson.id}-q10`,
        type: "order_sentence",
        category: "Sắp xếp chuỗi mở rộng",
        prompt: `Sắp xếp 4 thẻ ký hiệu theo thứ tự: "${t[2].term} - ${t[3].term} - ${t[4].term} - ${t[5].term}"`,
        targetSentence: `${t[2].term} - ${t[3].term} - ${t[4].term} - ${t[5].term}`,
        tokens: [
          { id: "tok2-0", label: t[2].term, ...t[2] },
          { id: "tok2-1", label: t[3].term, ...t[3] },
          { id: "tok2-2", label: t[4].term, ...t[4] },
          { id: "tok2-3", label: t[5].term, ...t[5] },
        ],
        correctOrder: ["tok2-0", "tok2-1", "tok2-2", "tok2-3"],
        hint: `Xếp đúng chuỗi 4 ký hiệu: ${t[2].term} → ${t[3].term} → ${t[4].term} → ${t[5].term}.`,
      },
    ]),
  };
}

export function getPostLessonPractice(lesson, userName) {
  const id = Number(lesson?.id);
  if (id === 1) return buildLesson1Suite();
  if (id === 2) return buildLesson2Suite();
  if (id === 3) return buildLesson3Suite(userName);
  return buildFlexibleSuite(lesson || { id: id || 4, title: "Từ vựng tổng hợp" }, userName);
}
