import { useEffect } from "react";
import { useLocation } from "react-router-dom";

const titles = {
  "/": "Học ngôn ngữ ký hiệu Việt Nam",
  "/login": "Đăng nhập",
  "/register": "Đăng ký",
  "/dashboard": "Trang chủ",
  "/learning-path": "Lộ trình học",
  "/practice": "Luyện tập",
  "/practice-ai": "Luyện tập với AI",
  "/shop": "Cửa hàng đổi điểm",
  "/translate": "Dịch ký hiệu VSL",
  "/ranking": "Bảng xếp hạng",
  "/video": "Gọi video",
  "/friends/list": "Bạn bè",
  "/friends/friend-requests": "Lời mời kết bạn",
  "/friends/video-call-invites": "Lời mời & lịch hẹn",
  "/account/profile": "Hồ sơ",
  "/account/stats": "Thống kê",
  "/level": "Chọn cấp độ",
  "/onboarding": "Làm quen với SignMate",
  "/forgot-password": "Quên mật khẩu",
  "/reset-password": "Đặt lại mật khẩu",
  "/verify-email": "Xác minh email",
  "/faq": "Câu hỏi thường gặp",
  "/terms": "Điều khoản sử dụng",
  "/privacy": "Chính sách bảo mật",
  "/contact": "Liên hệ hỗ trợ",
};

export default function PageMetadata() {
  const { pathname } = useLocation();

  useEffect(() => {
    document.documentElement.lang = "vi";
    document.title = `${titles[pathname] || (pathname.includes("/lesson/") ? "Bài học" : pathname.endsWith("/result") ? "Kết quả kiểm tra" : pathname.includes("/quiz/") ? "Bài kiểm tra" : "Không tìm thấy trang")} | SignMate`;
  }, [pathname]);

  return null;
}
