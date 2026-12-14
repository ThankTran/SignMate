export const MIN_CAMERA_ZOOM = 1;
export const MAX_CAMERA_ZOOM = 2;

export function pinchCameraZoom(startZoom, startDistance, distance) {
  if (
    !Number.isFinite(startDistance) ||
    startDistance <= 0 ||
    !Number.isFinite(distance) ||
    distance <= 0
  )
    return startZoom;
  return (
    Math.round(
      Math.min(MAX_CAMERA_ZOOM, Math.max(MIN_CAMERA_ZOOM, (startZoom * distance) / startDistance)) *
        100,
    ) / 100
  );
}

export function cameraZoomCrop(width, height, zoom) {
  const factor = Math.min(MAX_CAMERA_ZOOM, Math.max(MIN_CAMERA_ZOOM, Number(zoom) || 1));
  const cropWidth = width / factor;
  const cropHeight = height / factor;
  return [(width - cropWidth) / 2, (height - cropHeight) / 2, cropWidth, cropHeight];
}

export async function createZoomedCameraStream(source, zoomRef) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = source;
  try {
    await video.play();
    const canvas = document.createElement("canvas");
    const settings = source.getVideoTracks()[0]?.getSettings?.() || {};
    canvas.width = video.videoWidth || settings.width || 640;
    canvas.height = video.videoHeight || settings.height || 480;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context || typeof canvas.captureStream !== "function") {
      video.pause();
      video.srcObject = null;
      return { stream: source, supportsZoom: false, stop() {} };
    }

    const draw = () => {
      if (video.readyState < 2) return;
      context.drawImage(
        video,
        ...cameraZoomCrop(canvas.width, canvas.height, zoomRef.current),
        0,
        0,
        canvas.width,
        canvas.height,
      );
    };
    draw();
    const stream = canvas.captureStream(25);
    const timer = window.setInterval(draw, 40);
    return {
      stream,
      supportsZoom: true,
      stop() {
        window.clearInterval(timer);
        stream.getTracks().forEach((track) => track.stop());
        video.pause();
        video.srcObject = null;
      },
    };
  } catch (error) {
    video.pause();
    video.srcObject = null;
    throw error;
  }
}
