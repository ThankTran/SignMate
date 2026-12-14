import { lockDocumentScroll } from "../../utils/scrollLock";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useDialogFocus } from "../../hooks/useDialogFocus";
import "./ui.css";

let locks = 0,
  previousInert;

export default function Modal({
  open = true,
  onClose,
  closeOnOutside = true,
  closeOnEscape = true,
  swipeToClose = false,
  labelledBy,
  describedBy,
  className = "",
  children,
}) {
  const swipeStart = useRef(null);
  const ref = useDialogFocus(onClose, { open, closeOnEscape });

  useEffect(() => {
    if (!open) {
      return;
    }

    const root = document.getElementById("root");
    const unlock = lockDocumentScroll();

    if (locks++ === 0) {
      previousInert = root?.inert;
    }

    if (root) {
      root.inert = true;
    }

    return () => {
      unlock();

      if (--locks === 0 && root) {
        root.inert = previousInert;
      }
    };
  }, [open]);

  if (!open) {
    return null;
  }

  return createPortal(
    <div
      className="ui-modal-backdrop"
      onTouchStartCapture={
        swipeToClose
          ? (event) => {
              if (event.touches.length !== 1) {
                swipeStart.current = null;
                return;
              }
              const touch = event.touches[0];
              swipeStart.current = { x: touch.clientX, y: touch.clientY, id: touch.identifier };
            }
          : undefined
      }
      onTouchMoveCapture={
        swipeToClose
          ? (event) => {
              const start = swipeStart.current;
              if (!start) return;
              const touch = event.touches[0];
              if (event.touches.length !== 1 || Math.abs(touch.clientY - start.y) > 24)
                swipeStart.current = null;
            }
          : undefined
      }
      onTouchCancelCapture={
        swipeToClose
          ? () => {
              swipeStart.current = null;
            }
          : undefined
      }
      onTouchEndCapture={
        swipeToClose
          ? (event) => {
              const start = swipeStart.current;
              swipeStart.current = null;
              if (!start) return;
              const touch = [...event.changedTouches].find((item) => item.identifier === start.id);
              if (!touch) return;
              const dx = touch.clientX - start.x;
              const dy = touch.clientY - start.y;
              if (dx < -56 && Math.abs(dx) > Math.abs(dy) * 1.5) onClose?.();
            }
          : undefined
      }
      onClick={(e) => {
        if (e.target === e.currentTarget && closeOnOutside) {
          onClose?.();
        }
      }}
    >
      <section
        ref={ref}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        className={`ui-modal ${className}`}
      >
        {children}
      </section>
    </div>,
    document.body,
  );
}
