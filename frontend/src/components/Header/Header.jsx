import { PanelLeftOpen } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import HeaderNotification from "./HeaderNotification";
import HeaderSettings from "./HeaderSettings";
import "./Header.css";

const MOBILE_TITLES = [
  { prefix: "/dashboard", title: "Trang chủ" },
  { prefix: "/learning-path/lesson", title: "Bài học" },
  { prefix: "/learning-path/quiz", title: "Kiểm tra" },
  { prefix: "/learning-path", title: "Lộ trình học" },
  { prefix: "/practice-ai", title: "Luyện tập AI" },
  { prefix: "/practice", title: "Luyện tập" },
  { prefix: "/translate", title: "Dịch ký hiệu" },
  { prefix: "/shop", title: "Cửa hàng" },
  { prefix: "/ranking", title: "Bảng xếp hạng" },
  { prefix: "/video", title: "Gọi video" },
  { prefix: "/friends/friend-requests", title: "Lời mời kết bạn" },
  { prefix: "/friends/video-call-invites", title: "Lịch hẹn gọi" },
  { prefix: "/friends", title: "Bạn bè" },
  { prefix: "/account/profile", title: "Hồ sơ" },
  { prefix: "/account/stats", title: "Thống kê" },
];

function getMobileTitle(pathname) {
  const match = MOBILE_TITLES.find((item) => pathname.startsWith(item.prefix));
  return match ? match.title : "SignMate";
}

export default function Header({ notifications = [], mobile, onOpenMenu }) {
  const { pathname } = useLocation();
  const mobileTitle = getMobileTitle(pathname);

  return (
    <header className="header">
      <div className="header__left">
        {mobile && (
          <>
            <button
              type="button"
              className="header-icon-btn"
              onClick={onOpenMenu}
              aria-label="Mở menu điều hướng"
            >
              <PanelLeftOpen size={22} strokeWidth={1.8} />
            </button>
            <Link
              to="/dashboard"
              className="header__mobile-brand"
              aria-label="SignMate — Trang chủ"
            >
              <img
                src="/logo-signmate.png"
                alt=""
                width={28}
                height={28}
                className="header__mobile-logo"
              />
              <span className="header__mobile-title">{mobileTitle}</span>
            </Link>
          </>
        )}
      </div>
      <div className="header__right">
        <HeaderNotification notifications={notifications} />
        <HeaderSettings />
      </div>
    </header>
  );
}
