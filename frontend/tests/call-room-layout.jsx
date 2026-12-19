import { createRoot } from "react-dom/client";
import CallRoom from "../src/components/VideoCall/CallRoom";
import { ConfirmContext } from "../src/hooks/useConfirm";
import "../src/index.css";
import "../src/pages/VideoCall/VideoCallPage.css";

// Run with npm run dev, then open /tests/call-room-layout.html. No camera, microphone or server calls.
const sizes = [
  [320, 568],
  [393, 700],
  [844, 390],
  [1280, 800],
];
const pause = () => new Promise((resolve) => setTimeout(resolve, 450));
const rect = (selector) => document.querySelector(selector).getBoundingClientRect();
const overlaps = (a, b) =>
  a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
if (!location.search) {
  document.getElementById("root").remove();
  document.body.style.cssText = "padding:16px;background:#eee;font:14px sans-serif";
  const title = document.createElement("h1");
  title.textContent = "Call room responsive checks";
  document.body.append(title);
  for (const [width, height] of sizes) {
    const label = document.createElement("p");
    label.id = `result-${width}`;
    label.textContent = `${width}×${height}: running`;
    const frame = document.createElement("iframe");
    frame.src = `?width=${width}`;
    frame.width = width;
    frame.height = height;
    frame.style.cssText = "display:block;border:1px solid #777;max-width:none";
    document.body.append(label, frame);
  }
  addEventListener("message", ({ data }) => {
    if (data?.type === "layout-result")
      document.getElementById(`result-${data.width}`).textContent =
        `${data.width}px: ${data.errors.length ? "FAIL " + data.errors.join(", ") : "PASS — header, PiP, controls, split, chat"}`;
  });
} else {
  createRoot(document.getElementById("root")).render(
    <ConfirmContext.Provider value={async () => false}>
      <CallRoom
        partner={{ name: "Người cùng luyện tập", avatar: "LA" }}
        duration={65}
        mediaOptions={{ camera: false, mic: false }}
        onEndCall={() => {}}
        onSafetyAction={() => {}}
        onNotice={() => {}}
      />
    </ConfirmContext.Provider>,
  );
  if (!new URLSearchParams(location.search).has("preview"))
    void (async () => {
      await pause();
      const errors = [];
      const check = (condition, message) => {
        if (!condition) errors.push(message);
      };
      const self = rect(".vc-self");
      const cameraOff = rect(".vc-camera-off-icon");
      check(
        cameraOff.top >= self.top && cameraOff.bottom <= self.bottom,
        "camera-off indicator clipped",
      );
      const toolbar = rect(".vc-call-toolbar");
      check(
        toolbar.left >= 0 && toolbar.right <= innerWidth && toolbar.bottom <= innerHeight,
        "toolbar outside viewport",
      );
      document.querySelectorAll(".vc-call-toolbar > button").forEach((button) => {
        const box = button.getBoundingClientRect();
        check(box.width >= 44 && box.height >= 44, "small touch target");
      });
      check(!overlaps(rect(".vc-self"), rect(".vc-call-header")), "PiP overlaps header");
      if (innerWidth <= 768) {
        check(rect(".vc-connection-pill").height <= 28, "connection label wraps");
        check(!overlaps(rect(".vc-call-hint"), toolbar), "hint overlaps toolbar");
      }
      document.querySelector('[aria-label="Chia đôi màn hình"]').click();
      await pause();
      check(!overlaps(rect(".vc-self"), rect(".vc-call-backdrop")), "split tiles overlap");
      check(
        document
          .querySelector('[aria-label="Thu nhỏ camera của bạn"]')
          .getAttribute("aria-pressed") === "true",
        "layout toggle failed",
      );
      if (!document.querySelector(".vc-chat"))
        document.querySelector('[aria-label="Trò chuyện"]').click();
      await pause();
      const chat = rect(".vc-chat");
      check(
        chat.left >= 0 && chat.right <= innerWidth && chat.bottom <= innerHeight,
        "chat outside viewport",
      );
      parent.postMessage(
        {
          type: "layout-result",
          width: Number(new URLSearchParams(location.search).get("width")),
          errors,
        },
        location.origin,
      );
    })().catch((error) =>
      parent.postMessage(
        {
          type: "layout-result",
          width: Number(new URLSearchParams(location.search).get("width")),
          errors: [error.message],
        },
        location.origin,
      ),
    );
}
