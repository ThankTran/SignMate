import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";
import process from "node:process";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const usesAiGateway = (process.env.VITE_AI_GATEWAY ?? env.VITE_AI_GATEWAY) === "true";
  return {
  plugins: [react(), tailwindcss()],
  server: {
    proxy: usesAiGateway ? undefined : {
      "/api": {
        target: env.VITE_API_BASE_URL || "http://localhost:8080",
        changeOrigin: true,
        // These are same-origin browser requests; do not forward the Vite origin.
        configure: (proxy) => {
          proxy.on("proxyReq", (proxyReq) => proxyReq.removeHeader("origin"));
        },
      },
      "/vsl": {
        target: "http://127.0.0.1:8003",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/vsl/, ""),
      },
      "/handsign": {
        target: "http://127.0.0.1:8002",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/handsign/, ""),
      },
    },
  },
  };
});