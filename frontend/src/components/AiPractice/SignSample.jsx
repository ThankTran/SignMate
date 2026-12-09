import { useRef, useState } from "react";
import { Repeat2 } from "lucide-react";
import { handSign } from "../../services/handSign";

const SAMPLE_POSTERS = {
  "Trường học": "school",
  Đi: "go",
  "Xin lỗi": "sorry",
  "Cảm ơn": "thanks",
  "Học sinh": "student",
};

export function signSamplePoster(label) {
  const slug = SAMPLE_POSTERS[label];
  return slug ? `/videos/practice/${slug}-poster.jpg` : undefined;
}

export default function SignSample({ label }) {
  const player = useRef(null);
  const school = label === "Trường học";
  const [failed, setFailed] = useState(false);
  const [slow, setSlow] = useState(false);
  const [loop, setLoop] = useState(false);

  function toggleSpeed() {
    if (player.current) player.current.playbackRate = slow ? 1 : 0.5;
    setSlow(!slow);
  }

  return (
    <section className="sign-sample" aria-label={`Video mẫu ${label}`}>
      {failed ? (
        <p role="status">Hiện không có video mẫu phát được cho động tác này.</p>
      ) : (
        <>
          <video
            ref={player}
            src={school ? "/videos/vsl/W02455N.mp4" : handSign.sample(label)}
            poster={signSamplePoster(label)}
            controls
            playsInline
            loop={loop}
            preload="none"
            onError={() => setFailed(true)}
            onRateChange={(event) => setSlow(event.currentTarget.playbackRate === 0.5)}
            aria-label={`Động tác mẫu ${label}`}
          />
          <div className="practice-sample-controls">
            <button type="button" aria-pressed={slow} onClick={toggleSpeed}>
              Chậm 0,5×
            </button>
            <button type="button" aria-pressed={loop} onClick={() => setLoop(!loop)}>
              <Repeat2 size={16} aria-hidden="true" /> Lặp lại
            </button>
          </div>
        </>
      )}
      <p>Quan sát tay và khuôn mặt, sau đó thực hiện trọn vẹn động tác trong khung hình.</p>
    </section>
  );
}
