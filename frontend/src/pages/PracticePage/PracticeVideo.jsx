import { useRef, useState } from "react";
import { RotateCcw } from "lucide-react";

export default function PracticeVideo({ url, label }) {
  const video = useRef(null);
  const [failed, setFailed] = useState(false);

  async function replay() {
    const element = video.current;
    if (!element) return;
    setFailed(false);
    if (element.error) element.load();
    try {
      element.currentTime = 0;
      await element.play();
    } catch (error) {
      if (error.name !== "AbortError") setFailed(true);
    }
  }

  function pauseOtherVideos(event) {
    const playing = event.currentTarget;
    playing.closest("[data-practice-media]")?.querySelectorAll("video").forEach((element) => {
      if (element !== playing) element.pause();
    });
  }

  return (
    <div className="practice-video">
      <video ref={video} src={url} preload="metadata" controls controlsList="nodownload"
        playsInline muted aria-label={label} onPlay={pauseOtherVideos} onError={() => setFailed(true)} />
      {failed && <p className="practice-error" role="status">Không phát được video. Hãy thử tải lại.</p>}
      <button className="practice-replay" onClick={replay} aria-label={`${failed ? "Tải lại" : "Phát lại"} ${label.toLowerCase()}`}>
        <RotateCcw size={15} aria-hidden="true" /> {failed ? "Tải lại" : "Phát lại"}
      </button>
    </div>
  );
}
