// Serve only the production build and proxy API calls for an HTTPS test tunnel.
import http from "node:http";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../frontend/dist/", import.meta.url));
const port = Number(process.env.SIGNMATE_TEST_WEB_PORT || 3081);
const backendPort = Number(process.env.SIGNMATE_TEST_API_PORT || 18080);
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".mp4": "video/mp4", ".ico": "image/x-icon", ".json": "application/json" };

http.createServer(async (req, res) => {
  if (req.url.startsWith("/api/")) {
    const headers = { ...req.headers, host: `127.0.0.1:${backendPort}` };
    // Same-origin public requests terminate here; no cross-origin API is exposed.
    delete headers.origin;
    const upstream = http.request({ hostname: "127.0.0.1", port: backendPort, path: req.url, method: req.method, headers }, (response) => {
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
    });
    upstream.setTimeout(30000, () => upstream.destroy());
    upstream.on("error", () => {
      if (!res.headersSent) res.writeHead(502, { "Content-Type": "text/plain" });
      res.end("SignMate API is not available");
    });
    req.on("aborted", () => upstream.destroy());
    req.pipe(upstream);
    return;
  }
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    let filename = resolve(root, "." + pathname);
    if (!filename.startsWith(resolve(root) + sep) && filename !== resolve(root)) {
      res.writeHead(403).end();
      return;
    }
    let info = await stat(filename).catch(() => null);
    if (!info?.isFile()) {
      // Browser routes use the SPA entry. Missing assets must remain 404s.
      if (extname(pathname)) { res.writeHead(404).end(); return; }
      filename = resolve(root, "index.html");
      info = await stat(filename);
    }
    res.writeHead(200, {
      "Content-Type": mime[extname(filename)] || "application/octet-stream",
      "Content-Length": info.size,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    if (req.method === "HEAD") res.end();
    else createReadStream(filename).on("error", () => res.destroy()).pipe(res);
  } catch {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  }
}).listen(port, "127.0.0.1", () => console.log(`SignMate test web: http://127.0.0.1:${port}`));
