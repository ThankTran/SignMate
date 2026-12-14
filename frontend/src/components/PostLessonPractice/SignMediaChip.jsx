import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Hand, X } from "lucide-react";
import { useTheoryVideo } from "../../hooks/useTheoryVideo";

export default function SignMediaChip({
  media,
  compact = false,
  hideLabel = false,
  autoPlay = true,
  interactive = true,
}) {
  const videoRef = useRef(null);
  const [failedUrl, setFailedUrl] = useState(null);
  const [fullscreen, setFullscreen] = useState(false);
  const { segment, error } = useTheoryVideo(media?.videoUrl ? null : media?.videoLabel);
  const resolvedVideoUrl =
    media?.videoUrl ||
    segment?.videoUrl ||
    (error || !media?.videoLabel ? media?.fallbackVideoUrl : null) ||
    null;
  const hasVideo = Boolean(resolvedVideoUrl) && failedUrl !== resolvedVideoUrl;

  useEffect(() => {
    if (!fullscreen) return undefined;
    const inlineVideo = videoRef.current;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      if (autoPlay && inlineVideo?.isConnected) inlineVideo.play().catch(() => {});
    };
  }, [fullscreen, autoPlay]);

  return (
    <div className={`plp-media ${compact ? "plp-media--compact" : ""}`}>
      {hasVideo ? (
        <div
          className="plp-media__video-wrap"
          role={interactive ? "button" : undefined}
          tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? "Phóng to video ký hiệu" : undefined}
          onClick={(event) => {
            if (!interactive) return;
            event.stopPropagation();
            videoRef.current?.pause();
            setFullscreen(true);
          }}
          onKeyDown={(event) => {
            if (
              interactive &&
              event.target === event.currentTarget &&
              ["Enter", " "].includes(event.key)
            ) {
              event.preventDefault();
              event.stopPropagation();
              videoRef.current?.pause();
              setFullscreen(true);
            }
          }}
        >
          <video
            key={resolvedVideoUrl}
            ref={videoRef}
            src={resolvedVideoUrl}
            playsInline
            muted
            loop
            autoPlay={autoPlay}
            preload="metadata"
            onError={() => setFailedUrl(resolvedVideoUrl)}
          />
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
