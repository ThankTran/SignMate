export function resolveRtcConfig(serverConfig, env = {}) {
  const urls = (env.VITE_TURN_URL || "")
    .split(",")
    .map((url) => url.trim())
    .filter(Boolean);
  const config = {
    bundlePolicy: "max-bundle",
    iceServers: serverConfig.iceServers,
    iceTransportPolicy: env.VITE_ICE_TRANSPORT_POLICY || serverConfig.iceTransportPolicy || "all",
  };
  // Preserve explicit local overrides; Docker normally uses backend runtime configuration.
  if (urls.length) {
    if (!env.VITE_TURN_USERNAME || !env.VITE_TURN_CREDENTIAL) {
      throw new Error("Thiếu tên đăng nhập hoặc mật khẩu TURN.");
    }
    config.iceServers = [
      { urls: "stun:stun.l.google.com:19302" },
      { urls, username: env.VITE_TURN_USERNAME, credential: env.VITE_TURN_CREDENTIAL },
    ];
  }
  if (!["all", "relay"].includes(config.iceTransportPolicy)) {
    throw new Error("ICE transport policy phải là all hoặc relay.");
  }
  if (
    config.iceTransportPolicy === "relay" &&
    !config.iceServers?.some((server) => [server.urls].flat().some((url) => /^turns?:/.test(url)))
  ) {
    throw new Error("Chế độ relay yêu cầu cấu hình TURN server.");
  }
  return config;
}
