import { useRef, useState } from "react";
import { X } from "lucide-react";
import Modal from "../../components/ui/Modal";

export default function PracticeVideo({ url, label }) {
  const video = useRef(null);
  const [failedUrl, setFailedUrl] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const failed = failedUrl === url;
  function close() {
    setExpanded(false);
    video.current?.play().catch(() => {});
  }
  return (
    <div className="practice-video">
      <button
        type="button"
        className="practice-video__preview"
        aria-label={`Phóng to ${label.toLowerCase()}`}
        onClick={() => {
          video.current?.pause();
          setExpanded(true);
        }}
      >
        <video
          key={url}
          ref={video}
          src={url}
          autoPlay
          loop
          playsInline
          muted
          preload="metadata"
          aria-label={label}
          onError={() => setFailedUrl(url)}
        />
      </button>
      {failed && (
        <div className="practice-video__error" role="status">
          <p>Không tải được video.</p>
          <button
            type="button"
            className="practice-button"
            onClick={() => {
              setFailedUrl(null);
              video.current?.load();
              video.current?.play().catch(() => {});
            }}
          >
            Tải lại video
          </button>
        </div>
      )}
      {expanded && (
        <Modal className="practice-video-modal" onClose={close} labelledBy="practice-video-title">
          <header>
            <h2 id="practice-video-title">{label}</h2>
            <button
              type="button"
              className="practice-button practice-icon-button"
              aria-label="Đóng video phóng to"
              onClick={close}
            >
              <X size={20} />
            </button>
          </header>
          <video src={url} controls autoPlay loop playsInline muted aria-label={label} />
        </Modal>
      )}
    </div>
  );
}
