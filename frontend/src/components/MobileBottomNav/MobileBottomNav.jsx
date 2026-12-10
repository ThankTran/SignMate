import { NavLink, useLocation } from "react-router-dom";
import { Home, BookOpen, Gamepad2, Languages, LayoutGrid } from "lucide-react";
import "./MobileBottomNav.css";

const MORE_PATHS = ["/video", "/friends", "/shop", "/ranking", "/account"];

export default function MobileBottomNav({ onOpenMore, moreOpen }) {
  const { pathname } = useLocation();
  const isPracticeActive = pathname.startsWith("/practice");
  const isMoreActive = moreOpen || MORE_PATHS.some((prefix) => pathname.startsWith(prefix));

  return (
    <nav className="mobile-bottom-nav" aria-label="Điều hướng nhanh di động">
      <NavLink
        to="/dashboard"
        end
        className={({ isActive }) =>
          `mobile-bottom-nav__item ${isActive ? "mobile-bottom-nav__item--active" : ""}`
        }
      >
        <span className="mobile-bottom-nav__icon">
          <Home size={20} strokeWidth={2} aria-hidden="true" />
        </span>
        <span className="mobile-bottom-nav__label">Trang chủ</span>
      </NavLink>

      <NavLink
        to="/learning-path"
        className={({ isActive }) =>
          `mobile-bottom-nav__item ${isActive ? "mobile-bottom-nav__item--active" : ""}`
        }
      >
        <span className="mobile-bottom-nav__icon">
          <BookOpen size={20} strokeWidth={2} aria-hidden="true" />
        </span>
        <span className="mobile-bottom-nav__label">Học tập</span>
      </NavLink>

      <NavLink
        to="/practice"
        className={`mobile-bottom-nav__item ${
          isPracticeActive ? "mobile-bottom-nav__item--active" : ""
        }`}
      >
        <span className="mobile-bottom-nav__icon">
          <Gamepad2 size={20} strokeWidth={2} aria-hidden="true" />
        </span>
        <span className="mobile-bottom-nav__label">Luyện tập</span>
      </NavLink>

      <NavLink
        to="/translate"
        className={({ isActive }) =>
          `mobile-bottom-nav__item ${isActive ? "mobile-bottom-nav__item--active" : ""}`
        }
      >
        <span className="mobile-bottom-nav__icon">
          <Languages size={20} strokeWidth={2} aria-hidden="true" />
        </span>
        <span className="mobile-bottom-nav__label">Dịch VSL</span>
      </NavLink>

      <button
        type="button"
        onClick={onOpenMore}
        aria-expanded={moreOpen}
        aria-label="Mở thêm tính năng"
        className={`mobile-bottom-nav__item ${
          isMoreActive ? "mobile-bottom-nav__item--active" : ""
        }`}
      >
        <span className="mobile-bottom-nav__icon">
          <LayoutGrid size={20} strokeWidth={2} aria-hidden="true" />
        </span>
        <span className="mobile-bottom-nav__label">Thêm</span>
      </button>
    </nav>
  );
}
