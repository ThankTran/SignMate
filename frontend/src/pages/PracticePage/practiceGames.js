import { Link2, MessagesSquare, ScanEye, Search } from "lucide-react";

export const games = {
  MATCHING: {
    title: "Nối từ",
    description: "Nối video ký hiệu với nghĩa tương ứng.",
    theme: "green",
    Icon: Link2,
  },
  CONTEXT: {
    title: "Ký hiệu theo ngữ cảnh",
    description: "Chọn ký hiệu phù hợp với tình huống giao tiếp.",
    theme: "orange",
    Icon: MessagesSquare,
  },
  GUESS_MEANING: {
    title: "Đoán nghĩa ký hiệu",
    description: "Xem video và chọn nghĩa tiếng Việt chính xác.",
    theme: "purple",
    Icon: ScanEye,
  },
  FIND_SIGN: {
    title: "Tìm đúng ký hiệu",
    description: "Chọn video tương ứng với từ vựng cho trước.",
    theme: "blue",
    Icon: Search,
  },
};

export const roundChoices = [5, 10, 15, 20];

const dateFormat = new Intl.DateTimeFormat("vi-VN", { dateStyle: "medium", timeStyle: "short" });
const percentFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

export const practiceDate = (date) => dateFormat.format(new Date(date));
export const practiceAccuracy = (accuracy) => `${percentFormat.format(accuracy)}%`;

export function practiceDuration(seconds) {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;
  return minutes ? `${minutes} phút ${remaining} giây` : `${remaining} giây`;
}
