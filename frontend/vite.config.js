import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";
import process from "node:process";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const usesAiGateway = (process.env.VITE_AI_GATEWAY ?? env.VITE_AI_GATEWAY) === "true";
  const dockerTarget =
    mode === "docker" ? `http://127.0.0.1:${process.env.SIGNMATE_WEB_PORT || 3080}` : undefined;
  return {
    plugins: [react(), tailwindcss()],
    server: {
      proxy: usesAiGateway
        ? undefined
        : {
            "/api": {
              target: dockerTarget || env.VITE_API_BASE_URL || "http://localhost:8080",
              changeOrigin: true,
              // These are same-origin browser requests; do not forward the Vite origin.
              configure: (proxy) => {
                proxy.on("proxyReq", (proxyReq) => proxyReq.removeHeader("origin"));
              },
            },
            "/vsl": {
              target: dockerTarget || "http://127.0.0.1:8003",
              changeOrigin: true,
              rewrite: dockerTarget ? undefined : (path) => path.replace(/^\/vsl/, ""),
            },
            "/handsign": {
              target: dockerTarget || "http://127.0.0.1:8002",
              changeOrigin: true,
              rewrite: dockerTarget ? undefined : (path) => path.replace(/^\/handsign/, ""),
            },
          },
    },
  };
});
