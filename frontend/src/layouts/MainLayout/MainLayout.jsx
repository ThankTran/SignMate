import { useState } from "react";
import { PanelLeftClose } from "lucide-react";
import { Outlet, useLocation } from "react-router-dom";
import Sidebar from "../../components/Sidebar/Sidebar";
import Header from "../../components/Header/Header";
import Footer from "../../components/Footer/Footer";
import MobileBottomNav from "../../components/MobileBottomNav/MobileBottomNav";
import Modal from "../../components/ui/Modal";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useProgress } from "../../hooks/useProgress";
import "./MainLayout.css";
export default function MainLayout() {
  const { notifications } = useProgress();
  const [collapsed, setCollapsed] = useState(false),
    [drawer, setDrawer] = useState(null);
  const location = useLocation(),
    mobile = useMediaQuery("(max-width:768px)"),
    user = useCurrentUser();
  const drawerOpen = mobile && drawer === location.key;
  const focus = /^\/learning-path\/(lesson|quiz)\//.test(location.pathname);
  const isLessonPractice =
    /^\/learning-path\/lesson\//.test(location.pathname) &&
    new URLSearchParams(location.search).get("step") === "practice";
  const hideMobileHeader =
    mobile && (isLessonPractice || /^\/learning-path\/quiz\//.test(location.pathname));
  const showBottomNav = mobile && !focus;

  return (
    <div
      className={`main-layout ${collapsed && !mobile ? "main-layout--collapsed" : ""} ${
        showBottomNav ? "main-layout--has-bottom-nav" : ""
      }`}
    >
      <a className="skip-link" href="#main-content">
        Bỏ qua tới nội dung chính
      </a>
      {!mobile && (
        <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((v) => !v)} user={user} />
      )}
      <Modal
        open={drawerOpen}
        swipeToClose
        onClose={() => setDrawer(null)}
        labelledBy="mobile-nav-title"
        className="mobile-nav-drawer"
      >
        <h2 id="mobile-nav-title" className="sr-only">
          Điều hướng
        </h2>
        <button
          type="button"
          className="drawer-close"
          onClick={() => setDrawer(null)}
          aria-label="Đóng menu"
        >
          <PanelLeftClose size={22} strokeWidth={1.8} />
        </button>
        <div
          className="mobile-nav-drawer__body"
          onClick={(e) => {
            if (e.target.closest("a[href]")) {
              setDrawer(null);
            }
          }}
        >
          <Sidebar collapsed={false} user={user} />
        </div>
      </Modal>
      <div className="main-layout__content">
        {!hideMobileHeader && (
          <Header
            notifications={notifications}
            onOpenMenu={() => setDrawer(location.key)}
            mobile={mobile}
          />
        )}
        <main id="main-content" tabIndex={-1} className="main-layout__body">
          <div className="main-layout__page">
            <Outlet />
          </div>
          {!focus && <Footer />}
        </main>
      </div>
      {showBottomNav && (
        <MobileBottomNav onOpenMore={() => setDrawer(location.key)} moreOpen={drawerOpen} />
      )}
    </div>
  );
}
