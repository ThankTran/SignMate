import { getSession } from "./localAuth.js";

export function aiGatewayHeaders(base, method) {
  if (
    import.meta.env?.VITE_AI_GATEWAY !== "true" ||
    method !== "POST" ||
    (base !== "/handsign" && base !== "/vsl")
  ) {
    return {};
  }

  const token = getSession()?.token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function mediaUploadLimitMib() {
  return Number(import.meta.env?.VITE_MEDIA_UPLOAD_MIB) || 0;
}

export function assertMediaUploadSize(file) {
  const limit = mediaUploadLimitMib();
  if (limit > 0 && file?.size > limit * 1024 * 1024) {
    throw new Error(`Tệp tối đa ${limit} MB. Hãy dùng clip ngắn hơn hoặc giảm độ phân giải.`);
  }
}

export function isInlineVslVideo(path) {
  return (
    import.meta.env?.VITE_AI_GATEWAY === "true" &&
    typeof path === "string" &&
    path.startsWith("data:video/mp4;base64,") &&
    /^data:video\/mp4;base64,[a-zA-Z0-9+/]+={0,2}$/.test(path)
  );
}
