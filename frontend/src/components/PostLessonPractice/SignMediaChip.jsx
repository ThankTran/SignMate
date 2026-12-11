import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Hand, Maximize2, Play, RotateCcw, X } from "lucide-react";
import { useTheoryVideo } from "../../hooks/useTheoryVideo";

export default function SignMediaChip({
  media,
  compact = false,
  hideLabel = false,
  autoPlay = false,
}) {
  const videoRef = useRef(null);
  const [failedUrl, setFailedUrl] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const { segment, error } = useTheoryVideo(media?.videoUrl ? null : media?.videoLabel);
  const resolvedVideoUrl =
    media?.videoUrl || segment?.videoUrl || (error || !media?.videoLabel ? media?.fallbackVideoUrl : null) || null;
  const hasVideo = Boolean(resolvedVideoUrl) && failedUrl !== resolvedVideoUrl;

  useEffect(() => {
    if (!fullscreen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [fullscreen]);

  function togglePlay(e) {
    e?.stopPropagation?.();
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      if (video.ended) video.currentTime = 0;
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  }

  return (
    <div className={`plp-media ${compact ? "plp-media--compact" : ""}`}>
      {hasVideo ? (
        <div className="plp-media__video-wrap">
          <video
            key={resolvedVideoUrl}
            ref={videoRef}
            src={resolvedVideoUrl}
            playsInline
            muted
            loop
            autoPlay={autoPlay}
            preload="metadata"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => setPlaying(false)}
            onError={() => setFailedUrl(resolvedVideoUrl)}
          />
          <button
            type="button"
            className="plp-media__expand-btn"
            onClick={(e) => {
              e.stopPropagation();
              setFullscreen(true);
            }}
            aria-label="Phóng to toàn màn hình"
            title="Phóng to toàn màn hình"
          >
            <Maximize2 size={14} />
          </button>
          <button
            type="button"
            className="plp-media__play-btn"
            onClick={togglePlay}
            aria-label={playing ? `Tạm dừng video ${media.term}` : `Phát video ${media.term}`}
          >
            {playing ? <RotateCcw size={14} /> : <Play size={14} fill="currentColor" />}
          </button>
        </div>
      ) : (
        <div className="plp-media__fallback" aria-label={`Minh họa ký hiệu ${media?.term || ""}`}>
          <span className="plp-media__badge" aria-hidden="true">
            {media?.emoji || media?.badge || <Hand size={compact ? 20 : 26} />}
          </span>
          {!hideLabel && media?.cue && <span className="plp-media__cue">{media.cue}</span>}
          {hideLabel && (
            <span className="plp-media__cue">{media?.cue || "Quan sát động tác ký hiệu"}</span>
          )}
        </div>
      )}
      {!hideLabel && media?.term && <span className="plp-media__label">{media.term}</span>}
      {fullscreen &&
        hasVideo &&
        createPortal(
          <div
            className="plp-fullscreen-backdrop"
            role="dialog"
            aria-modal="true"
            aria-label="Xem video ký hiệu toàn màn hình"
            onClick={(e) => {
              e.stopPropagation();
              setFullscreen(false);
            }}
          >
            <div className="plp-fullscreen-modal" onClick={(e) => e.stopPropagation()}>
              <button
                type="button"
                className="plp-fullscreen-close"
                onClick={() => setFullscreen(false)}
                aria-label="Đóng toàn màn hình"
              >
                <X size={22} />
              </button>
              <video
                src={resolvedVideoUrl}
                controls
                autoPlay
                loop
                muted
                playsInline
                className="plp-fullscreen-video"
              />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
