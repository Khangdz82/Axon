// Zero-dependency local HTTP server for Axon WebAssembly 3.0 Studio
// Sets COOP + COEP headers so SharedArrayBuffer & W3C WebAssembly Threads work on localhost.
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const ROOT_REAL = await fs.realpath(ROOT);
const ROOT_PREFIX = ROOT_REAL.endsWith(path.sep) ? ROOT_REAL : ROOT_REAL + path.sep;

const rawPort = process.env.PORT || process.argv[2] || "8080";
const PORT = /^\d+$/.test(String(rawPort)) ? Number(rawPort) : NaN;
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error(`[Axon Wasm 3.0 Studio] Invalid PORT "${rawPort}": must be an integer in 1..65535.`);
  process.exit(1);
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
  ".wit": "text/plain; charset=utf-8",
  ".ax": "text/plain; charset=utf-8",
  ".ts": "text/plain; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

const BLOCKED_FILES = new Set(["serve.mjs", "build.ps1"]);

const SECURITY_HEADERS = {
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Embedder-Policy": "require-corp",
  "Cross-Origin-Resource-Policy": "same-origin",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "no-referrer",
  "Cache-Control": "no-cache",
};

function sendText(res, status, text, method, extraHeaders = {}) {
  const body = Buffer.from(text, "utf8");
  res.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": body.byteLength,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    ...extraHeaders,
  });
  if (method === "HEAD") {
    res.end();
  } else {
    res.end(body);
  }
}

function isWithinRoot(candidate) {
  return candidate === ROOT_REAL || candidate.startsWith(ROOT_PREFIX);
}

function isBlockedPath(candidate) {
  const relFromRoot = path.relative(ROOT_REAL, candidate);
  if (relFromRoot && !relFromRoot.startsWith("..") && !path.isAbsolute(relFromRoot)) {
    for (const seg of relFromRoot.split(path.sep)) {
      if (seg.startsWith(".")) return true;
    }
  }
  const base = path.basename(candidate);
  return base.startsWith(".") || BLOCKED_FILES.has(base.toLowerCase());
}

const server = http.createServer(async (req, res) => {
  const method = req.method || "GET";
  if (method !== "GET" && method !== "HEAD") {
    sendText(res, 405, "Method Not Allowed", method, { Allow: "GET, HEAD" });
    return;
  }

  const rawPath = (req.url || "/").split("?")[0];
  if (rawPath.includes("\0") || rawPath.includes("\\")) {
    sendText(res, 400, "Bad Request", method);
    return;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(rawPath);
  } catch (err) {
    console.warn("[serve] Rejected malformed URL encoding:", rawPath, err.message);
    sendText(res, 400, "Bad Request", method);
    return;
  }

  if (decodedPath.includes("\0") || decodedPath.includes("\\")) {
    sendText(res, 400, "Bad Request", method);
    return;
  }

  const rel = decodedPath === "/" ? "index.html" : decodedPath.replace(/^\/+/, "");
  const abs = path.resolve(ROOT_REAL, rel);
  if (!isWithinRoot(abs) || isBlockedPath(abs)) {
    sendText(res, 403, "Forbidden", method);
    return;
  }

  try {
    const real = await fs.realpath(abs);
    if (!isWithinRoot(real) || isBlockedPath(real)) {
      sendText(res, 403, "Forbidden", method);
      return;
    }
    const st = await fs.stat(real);
    if (!st.isFile()) {
      sendText(res, 404, "Not Found", method);
      return;
    }
    const ext = path.extname(real).toLowerCase();
    if (method === "HEAD") {
      res.writeHead(200, {
        "Content-Type": MIME[ext] || "application/octet-stream",
        "Content-Length": st.size,
        ...SECURITY_HEADERS,
      });
      res.end();
      return;
    }
    const data = await fs.readFile(real);
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Content-Length": data.byteLength,
      ...SECURITY_HEADERS,
    });
    res.end(data);
  } catch (err) {
    if (err && (err.code === "ENOENT" || err.code === "ENOTDIR")) {
      sendText(res, 404, "Not Found", method);
    } else if (err && err.code === "EACCES") {
      sendText(res, 403, "Forbidden", method);
    } else {
      console.error("[serve] Unexpected filesystem error:", err);
      sendText(res, 500, "Internal Server Error", method);
    }
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[Axon Wasm 3.0 Studio] http://127.0.0.1:${PORT}/ (COOP+COEP enabled)`);
});
