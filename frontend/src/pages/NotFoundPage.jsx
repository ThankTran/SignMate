import { Link } from "react-router-dom";
export default function NotFoundPage() {
  return (
    <main className="not-found">
      <svg width="180" height="130" viewBox="0 0 180 130" aria-hidden="true">
        <rect x="20" y="15" width="140" height="95" rx="20" fill="#e1f5ee" />
        <path d="M50 75 Q90 30 130 75" fill="none" stroke="#0f6e56" strokeWidth="6" />
        <circle cx="65" cy="48" r="5" fill="#0f6e56" />
        <circle cx="115" cy="48" r="5" fill="#0f6e56" />
      </svg>
      <h1 className="text-h1">Không tìm thấy trang</h1>
      <p>Trang này có thể đã được chuyển hoặc đường dẫn chưa đúng.</p>
      <nav>
        <Link to="/dashboard">Về Dashboard</Link>
        <Link to="/">Trang chủ</Link>
      </nav>
    </main>
  );
}
