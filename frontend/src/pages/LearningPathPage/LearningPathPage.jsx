import EmptyState from "../../components/ui/EmptyState";
import DailyQuests from "../../components/LearningPath/DailyQuests";
import "./LearningPathPage.css";

import SCurvePath from "../../components/LearningPath/SCurvePath";
import ProgressWidget from "../../components/LearningPath/ProgressWidget";
import { useDashboard } from "../../hooks/useLearningData";
import ApiState from "../../components/ApiState";

const LearningPathPage = () => {
  const { data, error, retry } = useDashboard();

  if (!data || error) {
    return <ApiState error={error} retry={retry} variant="learning-path" />;
  }

  if (!data.chapters.length) {
    return (
      <EmptyState
        title="Chưa có chương học"
        description="Lộ trình sẽ xuất hiện khi nội dung được cập nhật."
        to="/dashboard"
        actionLabel="Về trang chủ"
      />
    );
  }

  return (
    <div className="lp-page">
      {/* ========== LEFT COLUMN ========== */}
      <div className="lp-page__main">
        <SCurvePath chapters={data.chapters} />
      </div>

      {/* ========== RIGHT COLUMN ========== */}
      <aside className="lp-page__sidebar">
        <ProgressWidget stats={data.stats} chapters={data.chapters} />
        <section className="lp-page__daily">
          <DailyQuests quests={data.dailyQuests} />
          <p className="lp-page__daily-note">{data.stats.xpToday} XP đã được ghi nhận hôm nay.</p>
        </section>
      </aside>
    </div>
  );
};

export default LearningPathPage;
