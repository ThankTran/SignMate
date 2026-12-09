import { Camera, Hand, ScanFace, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { formRating } from "../../services/handSign";
import "./AiAnalyticsCard.css";
const RADAR_AXES = ["Tay trái", "Tay phải", "Khuôn mặt", "So với mẫu", "Nhận dạng"];
const radarPoint = (index, value) => {
  const angle = (index * 2 * Math.PI) / RADAR_AXES.length - Math.PI / 2;
  const radius = (56 * value) / 100;
  return [72 + radius * Math.cos(angle), 72 + radius * Math.sin(angle)];
};
const radarPolygon = (values) =>
  values.map((value, index) => radarPoint(index, value).join(",")).join(" ");

function FormRadar({ values }) {
  const complete = values.every(Number.isFinite);
  return (
    <figure className="ai-radar">
      <figcaption>Hồ sơ động tác</figcaption>
      <svg viewBox="0 0 144 144" aria-hidden="true">
        {[25, 50, 75, 100].map((level) => (
          <polygon key={level} points={radarPolygon(RADAR_AXES.map(() => level))} />
        ))}
        {RADAR_AXES.map((name, index) => {
          const [x, y] = radarPoint(index, 100);
          return <line key={name} x1="72" y1="72" x2={x} y2={y} />;
        })}
        {complete && <polygon className="ai-radar__shape" points={radarPolygon(values)} />}
        {values.map((value, index) => {
          if (!Number.isFinite(value)) return null;
          const [x, y] = radarPoint(index, value);
          return <circle key={RADAR_AXES[index]} cx={x} cy={y} r="3" />;
        })}
      </svg>
      <dl>
        {RADAR_AXES.map((label, index) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{Number.isFinite(values[index]) ? `${Math.round(values[index])}%` : "Chưa có"}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}

export default function AiAnalyticsCard({ result, phase, showRadar = false }) {
  const score = result?.form?.score;
  const regions = result?.form?.region_scores;
  const [displayed, setDisplayed] = useState(0);
  useEffect(() => {
    if (!Number.isFinite(score)) return;
    let frame;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    const tick = (time) => {
      const fraction = reduced ? 1 : Math.min(1, (time - start) / 800);
      setDisplayed(score * (1 - (1 - fraction) ** 3));
      if (fraction < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [score]);
  const circumference = 2 * Math.PI * 54;

  return (
    <section className="ai-analytics" aria-label="Điểm động tác" aria-busy={phase === "processing"}>
      <div className="ai-analytics__header">
        <h2 className="ai-analytics__title text-h2">Phân tích động tác</h2>
      </div>
      {phase === "processing" && (
        <div className="ai-analytics__processing" role="status">
          <span className="ai-analytics__loader" aria-hidden="true" />
          <strong>AI đang phân tích động tác</strong>
          <p>Đang đối chiếu video với mẫu và chấm từng vùng. Bạn có thể thả lỏng tay.</p>
        </div>
      )}
      {phase !== "processing" && (
        <>
          {(phase === "processing" || phase === "recording") && (
            <p className="ai-analytics__status" role="status">
              {phase === "processing"
                ? "AI đang chấm động tác…"
                : "Đang ghi hình · Chấm điểm khi kết thúc"}
            </p>
          )}
          <div
            className="ai-analytics__gauge"
            aria-label={score == null ? "Chưa có điểm" : `${Math.round(score)} trên 100 điểm`}
          >
            <div className={`ai-analytics__gauge-ring${score == null ? " is-unscored" : ""}`}>
              <svg viewBox="0 0 120 120" className="ai-analytics__gauge-svg" aria-hidden="true">
                <circle className="ai-analytics__gauge-bg" cx="60" cy="60" r="54" />
                <circle
                  className="ai-analytics__gauge-fill"
                  cx="60"
                  cy="60"
                  r="54"
                  strokeDasharray={circumference}
                  strokeDashoffset={circumference * (1 - (score == null ? 0 : displayed) / 100)}
                />
              </svg>
              <div className="ai-analytics__gauge-value">
                {score == null ? (
                  <>
                    <Camera size={22} aria-hidden="true" />
                    <span className="ai-analytics__gauge-label">Chưa có điểm</span>
                  </>
                ) : (
                  <>
                    <span className="ai-analytics__gauge-num" aria-hidden="true">
                      {Math.round(displayed)}
                    </span>
                    <span className="ai-analytics__gauge-label">Điểm động tác</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <p className="ai-analytics__rating">
            {score == null
              ? "Cần nhận diện đủ khung xương tay để chấm điểm."
              : formRating(result?.form?.status)}
          </p>
          {showRadar && Number.isFinite(score) && (
            <FormRadar
              values={[
                regions?.left_hand,
                regions?.right_hand,
                regions?.face,
                result.form.reference_percentile,
                Number.isFinite(result.recognition?.confidence)
                  ? result.recognition.confidence * 100
                  : null,
              ]}
            />
          )}
          <h3 className="ai-analytics__match-title">Điểm từng vùng</h3>
          <div className="ai-analytics__metrics">
            {[
              ["left_hand", "Tay trái", Hand],
              ["right_hand", "Tay phải", Hand],
              ["face", "Khuôn mặt", ScanFace],
            ].map(([key, label, Icon]) => (
              <div className="ai-analytics__metric" key={key}>
                <span className="ai-analytics__metric-label">
                  <Icon size={16} aria-hidden="true" /> {label}
                </span>
                {result && regions?.[key] == null ? (
                  <span className="ai-analytics__metric-unavailable">
                    <TriangleAlert size={13} aria-hidden="true" /> Chưa rõ
                  </span>
                ) : (
                  <span className="ai-analytics__metric-val">
                    {regions?.[key] == null ? "—" : Math.round(regions[key])}
                    {regions?.[key] != null && <small> /100</small>}
                  </span>
                )}
                {regions?.[key] != null && (
                  <progress aria-label={label} value={regions[key]} max={100} />
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
