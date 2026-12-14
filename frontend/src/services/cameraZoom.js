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

export function cameraZoomCrop(width, height, zoom, aspectRatio = width / height) {
  const factor = Math.min(MAX_CAMERA_ZOOM, Math.max(MIN_CAMERA_ZOOM, Number(zoom) || 1));
  const target = Number.isFinite(aspectRatio) && aspectRatio > 0 ? aspectRatio : width / height;
  const cropWidth = Math.min(width, height * target) / factor;
  const cropHeight = Math.min(height, width / target) / factor;
  return [(width - cropWidth) / 2, (height - cropHeight) / 2, cropWidth, cropHeight];
}

export async function createZoomedCameraStream(source, zoomRef, { aspectRatio } = {}) {
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = source;
  try {
    await video.play();
    const canvas = document.createElement("canvas");
    const settings = source.getVideoTracks()[0]?.getSettings?.() || {};
    const sourceWidth = video.videoWidth || settings.width || 640;
    const sourceHeight = video.videoHeight || settings.height || 480;
    const [, , outputWidth, outputHeight] = cameraZoomCrop(
      sourceWidth,
      sourceHeight,
      1,
      aspectRatio,
    );
    canvas.width = Math.round(outputWidth);
    canvas.height = Math.round(outputHeight);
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
        ...cameraZoomCrop(sourceWidth, sourceHeight, zoomRef.current, aspectRatio),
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
